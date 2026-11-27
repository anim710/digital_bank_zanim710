import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { RequestStatus, RequestType } from "@/generated/prisma/enums";
import type { Db } from "../db";
import { isBackOffice, requireRole, type Actor } from "../authz";
import { conflict, forbidden, notFound, rejected } from "../errors";
import { transactionReference } from "../ids";
import { formatMoney } from "@/lib/money";
import { getSettings } from "./settings";
import { assertCanCredit, assertCanDebit, isUniqueViolation, lockAccount, postEntry, riskReasons } from "./ledger";
import { assertDebitAllowed } from "./rules";
import { notify, notifyRoles } from "./notifications";

export type CreateRequestInput = { accountId: string; type: RequestType; amount: bigint; description?: string };

/** A customer asks for a deposit or withdrawal; it stays PENDING (with a PENDING transaction) until staff review it. */
export async function createRequest(db: Db, actor: Actor, input: CreateRequestInput, idempotencyKey?: string) {
  requireRole(actor, "CUSTOMER");
  if (idempotencyKey) {
    const existing = await db.transaction.findUnique({
      where: { initiatedById_idempotencyKey: { initiatedById: actor.id, idempotencyKey } },
      include: { request: true },
    });
    if (existing?.request) return existing.request;
  }

  const account = await db.account.findUnique({
    where: { id: input.accountId },
    include: { owner: { select: { status: true, kycStatus: true } } },
  });
  if (!account || account.ownerId !== actor.id) throw notFound("Account not found");
  if (account.status !== "ACTIVE") throw rejected(`This account is ${account.status.toLowerCase()}`, "ACCOUNT_NOT_ACTIVE");

  const settings = await getSettings(db);
  if (input.amount > (account.singleTxnLimit ?? settings.maxSingleTransaction)) {
    throw rejected(
      `Amount exceeds the single transaction limit of ${formatMoney(account.singleTxnLimit ?? settings.maxSingleTransaction)}`,
      "LIMIT_SINGLE",
    );
  }
  if (input.type === "WITHDRAWAL") {
    if (account.owner.kycStatus !== "VERIFIED") {
      throw rejected("Customer identity must be verified before money can leave the account", "KYC_REQUIRED");
    }
    // Early feedback only: the authoritative check runs again under a row lock at approval time.
    const pending = await db.depositWithdrawalRequest.aggregate({
      _sum: { amount: true },
      where: { accountId: account.id, type: "WITHDRAWAL", status: "PENDING" },
    });
    if (account.balance - (pending._sum.amount ?? 0n) - input.amount < settings.minimumBalance) {
      throw rejected("Insufficient available balance for this withdrawal (including pending withdrawals)", "INSUFFICIENT_FUNDS");
    }
  }

  try {
    const request = await db.$transaction(async (tx) => {
      const txn = await tx.transaction.create({
        data: {
          reference: transactionReference(),
          type: input.type,
          status: "PENDING",
          amount: input.amount,
          description: input.description,
          senderAccountId: input.type === "WITHDRAWAL" ? account.id : null,
          receiverAccountId: input.type === "DEPOSIT" ? account.id : null,
          initiatedById: actor.id,
          idempotencyKey,
        },
      });
      const created = await tx.depositWithdrawalRequest.create({
        data: {
          type: input.type,
          amount: input.amount,
          description: input.description,
          accountId: account.id,
          requestedById: actor.id,
          transactionId: txn.id,
        },
      });
      await notifyRoles(tx, ["STAFF", "ADMIN"], {
        title: `New ${input.type.toLowerCase()} request`,
        body: `${formatMoney(input.amount)} for account ${account.accountNumber} is awaiting review.`,
        kind: "REVIEW",
      });
      return created;
    });
    return request;
  } catch (error) {
    if (idempotencyKey && isUniqueViolation(error)) {
      const existing = await db.depositWithdrawalRequest.findFirst({
        where: { transaction: { initiatedById: actor.id, idempotencyKey } },
      });
      if (existing) return existing;
    }
    throw error;
  }
}

export type ReviewInput = { decision: "APPROVE" | "REJECT"; note?: string };

/** Staff/admin approve or reject. Approval moves money under a row lock in one DB transaction. */
export async function reviewRequest(db: Db, actor: Actor, requestId: string, input: ReviewInput) {
  requireRole(actor, "ADMIN", "STAFF");
  return db.$transaction(async (tx) => {
    // Lock the request row so two reviewers cannot both act on it.
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "DepositWithdrawalRequest" WHERE id = ${requestId} FOR UPDATE`;
    if (!row) throw notFound("Request not found");
    const request = await tx.depositWithdrawalRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: { account: { select: { accountNumber: true, ownerId: true } } },
    });
    if (request.status !== "PENDING") throw conflict("This request has already been reviewed", "ALREADY_REVIEWED");
    if (request.requestedById === actor.id || request.account.ownerId === actor.id) {
      throw forbidden("You cannot review your own request");
    }

    const now = new Date();
    const amountText = formatMoney(request.amount);
    if (input.decision === "REJECT") {
      await tx.transaction.update({ where: { id: request.transactionId }, data: { status: "FAILED" } });
      const updated = await tx.depositWithdrawalRequest.update({
        where: { id: request.id },
        data: { status: "REJECTED", reviewedById: actor.id, reviewedAt: now, reviewNote: input.note },
      });
      await notify(tx, request.account.ownerId, {
        title: `${label(request.type)} rejected`,
        body: `Your ${request.type.toLowerCase()} request of ${amountText} was rejected.${input.note ? ` Note: ${input.note}` : ""}`,
        kind: "REQUEST",
        link: "/customer/requests",
      });
      return updated;
    }

    const account = await lockAccount(tx, request.accountId);
    const settings = await getSettings(tx);
    let flags: string[] = [];
    if (request.type === "WITHDRAWAL") {
      assertCanDebit(account);
      assertDebitAllowed({
        balance: account.balance,
        amount: request.amount,
        fee: 0n,
        minimumBalance: settings.minimumBalance,
        singleLimit: account.singleTxnLimit ?? settings.maxSingleTransaction,
      });
      flags = await riskReasons(tx, account, request.amount, settings.largeTxnThreshold, null);
      await postEntry(tx, account.id, request.transactionId, "DEBIT", request.amount);
    } else {
      assertCanCredit(account);
      if (request.amount >= settings.largeTxnThreshold) flags = ["Large cash deposit"];
      await postEntry(tx, account.id, request.transactionId, "CREDIT", request.amount);
    }
    await tx.transaction.update({
      where: { id: request.transactionId },
      data: {
        status: "COMPLETED",
        completedAt: now,
        flagged: flags.length > 0,
        flagReason: flags.length > 0 ? flags.join("; ") : null,
        flaggedAt: flags.length > 0 ? now : null,
      },
    });
    const updated = await tx.depositWithdrawalRequest.update({
      where: { id: request.id },
      data: { status: "APPROVED", reviewedById: actor.id, reviewedAt: now, reviewNote: input.note },
    });
    await notify(tx, request.account.ownerId, {
      title: `${label(request.type)} approved`,
      body: `Your ${request.type.toLowerCase()} of ${amountText} on account ${request.account.accountNumber} was approved.`,
      kind: request.type === "DEPOSIT" ? "MONEY_IN" : "REQUEST",
      link: `/customer/transactions/${request.transactionId}`,
    });
    return updated;
  });
}

const label = (type: RequestType) => (type === "DEPOSIT" ? "Deposit" : "Withdrawal");

export type ListRequestsQuery = { status?: RequestStatus; type?: RequestType; page: number; pageSize: number };

export async function listRequests(db: Db, actor: Actor, q: ListRequestsQuery) {
  const where: Prisma.DepositWithdrawalRequestWhereInput = {
    status: q.status,
    type: q.type,
    ...(isBackOffice(actor) ? {} : { account: { ownerId: actor.id } }),
  };
  const [items, total] = await Promise.all([
    db.depositWithdrawalRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        account: { select: { accountNumber: true, type: true, owner: { select: { id: true, name: true } } } },
        transaction: { select: { reference: true } },
      },
    }),
    db.depositWithdrawalRequest.count({ where }),
  ]);
  return { items, total };
}
