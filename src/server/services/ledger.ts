import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AccountStatus, EntryDirection, KycStatus, UserStatus } from "@/generated/prisma/enums";
import type { Tx } from "../db";
import { notFound, rejected } from "../errors";
import { assessRisk } from "./rules";

export type LockedAccount = {
  id: string;
  accountNumber: string;
  balance: bigint;
  status: AccountStatus;
  ownerId: string;
  dailyLimit: bigint | null;
  singleTxnLimit: bigint | null;
  createdAt: Date;
  ownerStatus: UserStatus;
  ownerKyc: KycStatus;
};

/**
 * Row-locks the given accounts (SELECT ... FOR UPDATE) in a deterministic id order so concurrent
 * operations on the same pair of accounts serialise instead of deadlocking. Must run inside a transaction.
 */
export async function lockAccounts(tx: Tx, ids: string[]): Promise<Map<string, LockedAccount>> {
  const sorted = [...new Set(ids)].sort();
  const rows = await tx.$queryRaw<LockedAccount[]>`
    SELECT a.id, a."accountNumber", a.balance, a.status::text AS status, a."ownerId",
           a."dailyLimit", a."singleTxnLimit", a."createdAt",
           u.status::text AS "ownerStatus", u."kycStatus"::text AS "ownerKyc"
    FROM "Account" a
    JOIN "User" u ON u.id = a."ownerId"
    WHERE a.id IN (${Prisma.join(sorted)})
    ORDER BY a.id
    FOR UPDATE OF a`;
  return new Map(rows.map((row) => [row.id, row]));
}

export async function lockAccount(tx: Tx, id: string): Promise<LockedAccount> {
  const account = (await lockAccounts(tx, [id])).get(id);
  if (!account) throw notFound("Account not found");
  return account;
}

/** Guards every debit: account active, owner active and KYC-verified. */
export function assertCanDebit(account: LockedAccount): void {
  if (account.status !== "ACTIVE") {
    throw rejected(`This account is ${account.status.toLowerCase()} and cannot send money`, "ACCOUNT_NOT_ACTIVE");
  }
  if (account.ownerStatus !== "ACTIVE") throw rejected("The account holder is not active", "CUSTOMER_NOT_ACTIVE");
  if (account.ownerKyc !== "VERIFIED") {
    throw rejected("Customer identity must be verified before money can leave the account", "KYC_REQUIRED");
  }
}

export function assertCanCredit(account: LockedAccount): void {
  if (account.status !== "ACTIVE" || account.ownerStatus !== "ACTIVE") {
    throw rejected("The receiving account cannot accept funds right now", "RECIPIENT_UNAVAILABLE");
  }
}

/** Applies one balance change and writes the matching immutable ledger row. Returns the new balance. */
export async function postEntry(
  tx: Tx,
  accountId: string,
  transactionId: string,
  direction: EntryDirection,
  amount: bigint,
): Promise<bigint> {
  const { balance } = await tx.account.update({
    where: { id: accountId },
    data: { balance: direction === "DEBIT" ? { decrement: amount } : { increment: amount } },
    select: { balance: true },
  });
  await tx.ledgerEntry.create({ data: { transactionId, accountId, direction, amount, balanceAfter: balance } });
  return balance;
}

export function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function transferredToday(tx: Tx, accountId: string): Promise<bigint> {
  const agg = await tx.transaction.aggregate({
    _sum: { amount: true },
    where: { senderAccountId: accountId, type: "TRANSFER", status: "COMPLETED", createdAt: { gte: startOfUtcDay() } },
  });
  return agg._sum.amount ?? 0n;
}

/** Gathers the context for the fraud rules and returns any reasons to flag this debit. */
export async function riskReasons(
  tx: Tx,
  account: LockedAccount,
  amount: bigint,
  largeThreshold: bigint,
  counterpartyId: string | null,
): Promise<string[]> {
  const [recentOutgoingCount, previous] = await Promise.all([
    tx.transaction.count({
      where: {
        senderAccountId: account.id,
        status: { in: ["COMPLETED", "PENDING"] },
        createdAt: { gte: new Date(Date.now() - 10 * 60_000) },
      },
    }),
    counterpartyId
      ? tx.transaction.count({
          where: { senderAccountId: account.id, receiverAccountId: counterpartyId, status: "COMPLETED" },
        })
      : Promise.resolve(1),
  ]);
  return assessRisk({
    amount,
    balanceBefore: account.balance,
    largeThreshold,
    recentOutgoingCount,
    isNewCounterparty: previous === 0,
    accountAgeDays: (Date.now() - account.createdAt.getTime()) / 86_400_000,
  });
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
