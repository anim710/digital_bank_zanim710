import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { TransactionStatus, TransactionType } from "@/generated/prisma/enums";
import type { Db } from "../db";
import { isBackOffice, requireRole, type Actor } from "../authz";
import { conflict, notFound, rejected } from "../errors";
import { formatMoney } from "@/lib/money";
import { lockAccounts, postEntry } from "./ledger";
import { notify, notifyRoles } from "./notifications";

export type ListTransactionsQuery = {
  q?: string;
  type?: TransactionType;
  status?: TransactionStatus;
  from?: string;
  to?: string;
  accountId?: string;
  customerId?: string;
  flagged?: boolean;
  page: number;
  pageSize: number;
};

const partySelect = {
  select: { id: true, accountNumber: true, ownerId: true, owner: { select: { name: true } } },
} as const;

async function ownAccountIds(db: Db, userId: string): Promise<string[]> {
  const accounts = await db.account.findMany({ where: { ownerId: userId }, select: { id: true } });
  return accounts.map((a) => a.id);
}

function dateRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
    // `to` is inclusive of the whole day
    ...(to ? { lt: new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 86_400_000) } : {}),
  };
}

export async function listTransactions(db: Db, actor: Actor, q: ListTransactionsQuery) {
  let scope: string[] | undefined;
  if (!isBackOffice(actor)) {
    scope = await ownAccountIds(db, actor.id);
    if (q.accountId) {
      if (!scope.includes(q.accountId)) throw notFound("Account not found");
      scope = [q.accountId];
    }
  } else if (q.accountId) {
    scope = [q.accountId];
  } else if (q.customerId) {
    scope = await ownAccountIds(db, q.customerId);
  }

  const where: Prisma.TransactionWhereInput = {
    type: q.type,
    status: q.status,
    createdAt: dateRange(q.from, q.to),
    ...(q.q ? { reference: { contains: q.q.trim(), mode: "insensitive" } } : {}),
    ...(q.flagged !== undefined && isBackOffice(actor) ? { flagged: q.flagged } : {}),
    ...(scope ? { OR: [{ senderAccountId: { in: scope } }, { receiverAccountId: { in: scope } }] } : {}),
  };

  const [rows, total] = await Promise.all([
    db.transaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { sender: partySelect, receiver: partySelect },
    }),
    db.transaction.count({ where }),
  ]);

  const mine = isBackOffice(actor) ? null : new Set(scope);
  const items = rows.map((t) => ({
    ...t,
    // Customers see direction relative to the accounts in scope; back office sees raw parties.
    direction: mine ? directionFor(mine, t.senderAccountId, t.receiverAccountId) : null,
    flagReason: isBackOffice(actor) ? t.flagReason : null,
    flagged: isBackOffice(actor) ? t.flagged : false,
  }));
  return { items, total };
}

function directionFor(mine: Set<string | undefined>, sender: string | null, receiver: string | null) {
  const out = sender !== null && mine.has(sender);
  const inc = receiver !== null && mine.has(receiver);
  if (out && inc) return "INTERNAL" as const;
  return out ? ("OUT" as const) : ("IN" as const);
}

export async function getTransaction(db: Db, actor: Actor, id: string) {
  const txn = await db.transaction.findFirst({
    where: { OR: [{ id }, { reference: id }] },
    include: {
      sender: partySelect,
      receiver: partySelect,
      entries: { orderBy: { createdAt: "asc" } },
      request: { select: { id: true, status: true, reviewNote: true, reviewedAt: true } },
      loan: { select: { id: true, reference: true } },
    },
  });
  if (!txn) throw notFound("Transaction not found");
  if (!isBackOffice(actor)) {
    const own = txn.sender?.ownerId === actor.id || txn.receiver?.ownerId === actor.id;
    // 404 rather than 403 so customers cannot probe for other people's transaction IDs.
    if (!own) throw notFound("Transaction not found");
    const mine = new Set(await ownAccountIds(db, actor.id));
    return {
      ...txn,
      // A customer only sees ledger rows (balances) of their own accounts.
      entries: txn.entries.filter((e) => mine.has(e.accountId)),
      direction: directionFor(mine, txn.senderAccountId, txn.receiverAccountId),
      flagged: false,
      flagReason: null,
    };
  }
  return { ...txn, direction: null };
}

/** Staff or admin flag a transaction for admin review. */
export async function flagTransaction(db: Db, actor: Actor, id: string, reason: string) {
  requireRole(actor, "ADMIN", "STAFF");
  const txn = await db.transaction.findUnique({ where: { id }, select: { id: true, reference: true, flagged: true } });
  if (!txn) throw notFound("Transaction not found");
  const updated = await db.transaction.update({
    where: { id },
    data: { flagged: true, flagReason: reason, flaggedById: actor.id, flaggedAt: new Date() },
  });
  await notifyRoles(db, ["ADMIN"], {
    title: "Transaction flagged for review",
    body: `${txn.reference} flagged by ${actor.name}: ${reason}`,
    kind: "REVIEW",
    link: `/admin/transactions/${id}`,
  });
  return updated;
}

export async function clearFlag(db: Db, actor: Actor, id: string) {
  requireRole(actor, "ADMIN");
  const { count } = await db.transaction.updateMany({ where: { id, flagged: true }, data: { flagged: false } });
  if (count === 0) throw conflict("Transaction is not flagged", "NOT_FLAGGED");
  return db.transaction.findUniqueOrThrow({ where: { id } });
}

/**
 * Admin reversal of a completed transfer: refunds amount + fee to the sender and takes the amount back
 * from the receiver, atomically. The original rows are kept; compensating ledger entries are appended.
 */
export async function reverseTransfer(db: Db, actor: Actor, id: string, reason: string) {
  requireRole(actor, "ADMIN");
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Transaction" WHERE id = ${id} FOR UPDATE`;
    if (!row) throw notFound("Transaction not found");
    const txn = await tx.transaction.findUniqueOrThrow({ where: { id } });
    if (txn.type !== "TRANSFER") throw rejected("Only fund transfers can be reversed", "NOT_REVERSIBLE");
    if (txn.status !== "COMPLETED") throw conflict("Only completed transfers can be reversed", "NOT_REVERSIBLE");
    if (!txn.senderAccountId || !txn.receiverAccountId) throw rejected("Transfer parties missing", "NOT_REVERSIBLE");

    const locked = await lockAccounts(tx, [txn.senderAccountId, txn.receiverAccountId]);
    const receiver = locked.get(txn.receiverAccountId)!;
    const sender = locked.get(txn.senderAccountId)!;
    if (receiver.balance < txn.amount) {
      throw rejected("The receiving account no longer holds enough funds to reverse this transfer", "INSUFFICIENT_FUNDS");
    }
    await postEntry(tx, receiver.id, txn.id, "DEBIT", txn.amount);
    await postEntry(tx, sender.id, txn.id, "CREDIT", txn.amount + txn.fee);
    const updated = await tx.transaction.update({
      where: { id },
      data: {
        status: "REVERSED",
        reversedById: actor.id,
        reversedAt: new Date(),
        flagged: false,
        flagReason: txn.flagReason ? `${txn.flagReason} | Reversed: ${reason}` : `Reversed: ${reason}`,
      },
    });
    const text = `Transfer ${txn.reference} of ${formatMoney(txn.amount)} was reversed by the bank.`;
    await notify(tx, sender.ownerId, { title: "Transfer reversed", body: text, kind: "TRANSFER", link: `/customer/transactions/${id}` });
    if (receiver.ownerId !== sender.ownerId) {
      await notify(tx, receiver.ownerId, { title: "Transfer reversed", body: text, kind: "TRANSFER", link: `/customer/transactions/${id}` });
    }
    return updated;
  });
}
