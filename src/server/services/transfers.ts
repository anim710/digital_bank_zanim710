import "server-only";
import type { Db } from "../db";
import { requireRole, type Actor } from "../authz";
import { notFound, rejected } from "../errors";
import { transactionReference } from "../ids";
import { formatMoney } from "@/lib/money";
import { getSettings } from "./settings";
import { verifyOtp, verifyPin, type OtpProof } from "./security";
import {
  assertCanCredit,
  assertCanDebit,
  isUniqueViolation,
  lockAccounts,
  postEntry,
  riskReasons,
  transferredToday,
} from "./ledger";
import { assertDebitAllowed } from "./rules";
import { notify, notifyRoles } from "./notifications";

export type TransferInput = {
  fromAccountId: string;
  toAccountNumber: string;
  /** Minor units, parsed server-side from a decimal string. */
  amount: bigint;
  description?: string;
  pin: string;
  otp?: OtpProof;
};

/**
 * Moves money between two accounts atomically: both balance updates, both ledger rows and the
 * transaction record commit together or not at all. Balances are read from row-locked rows, never
 * from the client.
 */
export async function transferFunds(db: Db, actor: Actor, input: TransferInput, idempotencyKey?: string) {
  requireRole(actor, "CUSTOMER");

  if (idempotencyKey) {
    const existing = await findByKey(db, actor.id, idempotencyKey);
    if (existing) return { transaction: existing, replayed: true };
  }

  await verifyPin(db, actor.id, input.pin);
  const settings = await getSettings(db);
  if (input.amount >= settings.otpThreshold) await verifyOtp(db, actor.id, "TRANSFER", input.otp);

  const recipient = await db.account.findUnique({
    where: { accountNumber: input.toAccountNumber },
    select: { id: true },
  });
  if (!recipient) throw rejected("No account exists with that account number", "RECIPIENT_NOT_FOUND");

  try {
    const transaction = await db.$transaction(async (tx) => {
      const locked = await lockAccounts(tx, [input.fromAccountId, recipient.id]);
      const from = locked.get(input.fromAccountId);
      const to = locked.get(recipient.id);
      if (!from || from.ownerId !== actor.id) throw notFound("Source account not found");
      if (!to) throw rejected("No account exists with that account number", "RECIPIENT_NOT_FOUND");
      if (from.id === to.id) throw rejected("Choose a different recipient account", "SAME_ACCOUNT");
      assertCanDebit(from);
      assertCanCredit(to);

      const ownTransfer = to.ownerId === actor.id;
      const fee = ownTransfer ? 0n : settings.transferFee;
      assertDebitAllowed({
        balance: from.balance,
        amount: input.amount,
        fee,
        minimumBalance: settings.minimumBalance,
        singleLimit: from.singleTxnLimit ?? settings.maxSingleTransaction,
        daily: { limit: from.dailyLimit ?? settings.dailyTransferLimit, spentToday: await transferredToday(tx, from.id) },
      });

      const reasons = ownTransfer ? [] : await riskReasons(tx, from, input.amount, settings.largeTxnThreshold, to.id);
      const now = new Date();
      const txn = await tx.transaction.create({
        data: {
          reference: transactionReference(now),
          type: "TRANSFER",
          status: "COMPLETED",
          amount: input.amount,
          fee,
          description: input.description,
          senderAccountId: from.id,
          receiverAccountId: to.id,
          initiatedById: actor.id,
          idempotencyKey,
          completedAt: now,
          flagged: reasons.length > 0,
          flagReason: reasons.length > 0 ? reasons.join("; ") : null,
          flaggedAt: reasons.length > 0 ? now : null,
        },
      });
      await postEntry(tx, from.id, txn.id, "DEBIT", input.amount + fee);
      await postEntry(tx, to.id, txn.id, "CREDIT", input.amount);

      const amountText = formatMoney(input.amount);
      await notify(tx, actor.id, {
        title: "Transfer completed",
        body: `${amountText} sent to account ${to.accountNumber}. Reference ${txn.reference}.`,
        kind: "TRANSFER",
        link: `/customer/transactions/${txn.id}`,
      });
      if (!ownTransfer) {
        await notify(tx, to.ownerId, {
          title: "Money received",
          body: `${amountText} received from account ${from.accountNumber}. Reference ${txn.reference}.`,
          kind: "MONEY_IN",
          link: `/customer/transactions/${txn.id}`,
        });
      }
      if (reasons.length > 0) {
        await notifyRoles(tx, ["ADMIN"], {
          title: "Suspicious transfer flagged",
          body: `${txn.reference} (${amountText}): ${reasons.join("; ")}`,
          kind: "REVIEW",
          link: `/admin/transactions/${txn.id}`,
        });
      }
      return txn;
    });
    return { transaction, replayed: false };
  } catch (error) {
    // Two concurrent submissions with the same Idempotency-Key: the loser returns the winner's result.
    if (idempotencyKey && isUniqueViolation(error)) {
      const existing = await findByKey(db, actor.id, idempotencyKey);
      if (existing) return { transaction: existing, replayed: true };
    }
    throw error;
  }
}

function findByKey(db: Db, userId: string, idempotencyKey: string) {
  return db.transaction.findUnique({
    where: { initiatedById_idempotencyKey: { initiatedById: userId, idempotencyKey } },
  });
}

/** Resolves a recipient for the confirmation step, exposing only a masked name. */
export async function lookupRecipient(db: Db, actor: Actor, accountNumber: string) {
  requireRole(actor, "CUSTOMER");
  const account = await db.account.findUnique({
    where: { accountNumber },
    select: { accountNumber: true, type: true, status: true, ownerId: true, owner: { select: { name: true } } },
  });
  if (!account) throw notFound("No account exists with that account number");
  return {
    accountNumber: account.accountNumber,
    type: account.type,
    canReceive: account.status === "ACTIVE",
    holderName: maskName(account.owner.name),
    ownAccount: account.ownerId === actor.id,
  };
}

export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part, i) => (i === 0 ? part : `${part[0]}.`))
    .join(" ");
}
