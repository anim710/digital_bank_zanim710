import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AccountStatus, AccountType } from "@/generated/prisma/enums";
import type { Db } from "../db";
import { isBackOffice, requireRole, type Actor } from "../authz";
import { notFound, rejected } from "../errors";
import { newAccountNumber } from "../ids";
import { isUniqueViolation } from "./ledger";
import { notify } from "./notifications";

const ownerSelect = { select: { id: true, name: true, email: true, status: true, kycStatus: true } } as const;

export async function listAccounts(
  db: Db,
  actor: Actor,
  q: { q?: string; type?: AccountType; status?: AccountStatus; ownerId?: string; page: number; pageSize: number },
) {
  const where: Prisma.AccountWhereInput = {
    type: q.type,
    status: q.status,
    ownerId: isBackOffice(actor) ? q.ownerId : actor.id,
    ...(q.q
      ? {
          OR: [
            { accountNumber: { contains: q.q.trim() } },
            { owner: { name: { contains: q.q.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.account.findMany({
      where,
      orderBy: { createdAt: isBackOffice(actor) ? "desc" : "asc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { owner: ownerSelect },
    }),
    db.account.count({ where }),
  ]);
  return { items, total };
}

export async function getAccount(db: Db, actor: Actor, id: string) {
  const account = await db.account.findUnique({ where: { id }, include: { owner: ownerSelect } });
  if (!account || (!isBackOffice(actor) && account.ownerId !== actor.id)) throw notFound("Account not found");
  return account;
}

export async function openAccount(db: Db, actor: Actor, input: { ownerId: string; type: AccountType; nickname?: string }) {
  requireRole(actor, "ADMIN", "STAFF");
  const owner = await db.user.findUnique({ where: { id: input.ownerId }, select: { role: true, status: true } });
  if (!owner || owner.role !== "CUSTOMER") throw notFound("Customer not found");
  if (owner.status !== "ACTIVE") throw rejected("Accounts can only be opened for active customers", "CUSTOMER_NOT_ACTIVE");

  // Random account numbers: retry the rare collision against the unique constraint.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const account = await db.account.create({
        data: { ...input, accountNumber: newAccountNumber(), createdById: actor.id },
        include: { owner: ownerSelect },
      });
      await notify(db, input.ownerId, {
        title: "New account opened",
        body: `Your ${input.type.toLowerCase()} account ${account.accountNumber} is ready to use.`,
        kind: "SECURITY",
        link: `/customer/accounts/${account.id}`,
      });
      return account;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new Error("Could not allocate a unique account number");
}

export type UpdateAccountInput = {
  nickname?: string | null;
  type?: AccountType;
  status?: AccountStatus;
  dailyLimit?: bigint | null;
  singleTxnLimit?: bigint | null;
};

/** Admin-only: account details, freeze/unfreeze/close and per-account limits. */
export async function updateAccount(db: Db, actor: Actor, id: string, input: UpdateAccountInput) {
  requireRole(actor, "ADMIN");
  const account = await db.account.findUnique({ where: { id }, select: { balance: true, status: true, ownerId: true, accountNumber: true } });
  if (!account) throw notFound("Account not found");
  if (account.status === "CLOSED") throw rejected("Closed accounts cannot be modified", "ACCOUNT_CLOSED");
  if (input.status === "CLOSED" && account.balance !== 0n) {
    throw rejected("Only accounts with a zero balance can be closed", "BALANCE_NOT_ZERO");
  }
  const updated = await db.account.update({ where: { id }, data: input, include: { owner: ownerSelect } });
  if (input.status && input.status !== account.status) {
    const verb = { ACTIVE: "reactivated", FROZEN: "frozen", CLOSED: "closed" }[input.status];
    await notify(db, account.ownerId, {
      title: `Account ${verb}`,
      body: `Your account ${account.accountNumber} has been ${verb} by the bank.`,
      kind: "SECURITY",
      link: `/customer/accounts/${id}`,
    });
  }
  return updated;
}
