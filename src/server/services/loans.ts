import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { EmploymentStatus, LoanStatus, LoanType } from "@/generated/prisma/enums";
import type { Db } from "../db";
import { isBackOffice, requireRole, type Actor } from "../authz";
import { conflict, forbidden, notFound, rejected } from "../errors";
import { loanReference, transactionReference } from "../ids";
import { formatMoney } from "@/lib/money";
import { getSettings } from "./settings";
import { verifyPin } from "./security";
import { assertCanCredit, assertCanDebit, lockAccount, postEntry } from "./ledger";
import { assertDebitAllowed, buildSchedule, DEFAULT_LOAN_RATES_BPS } from "./rules";
import { notify, notifyRoles } from "./notifications";

const OPEN_STATUSES: LoanStatus[] = ["PENDING", "UNDER_REVIEW", "APPROVED", "ACTIVE"];
const MAX_OPEN_LOANS = 3;

export type ApplyLoanInput = {
  accountId: string;
  type: LoanType;
  amount: bigint;
  termMonths: number;
  monthlyIncome: bigint;
  employmentStatus: EmploymentStatus;
  description?: string;
};

export async function applyForLoan(db: Db, actor: Actor, input: ApplyLoanInput) {
  requireRole(actor, "CUSTOMER");
  const account = await db.account.findUnique({ where: { id: input.accountId }, select: { ownerId: true, status: true } });
  if (!account || account.ownerId !== actor.id) throw notFound("Account not found");
  if (account.status !== "ACTIVE") throw rejected("Loans can only be paid into an active account", "ACCOUNT_NOT_ACTIVE");
  const open = await db.loan.count({ where: { borrowerId: actor.id, status: { in: OPEN_STATUSES } } });
  if (open >= MAX_OPEN_LOANS) throw rejected(`You can have at most ${MAX_OPEN_LOANS} open loans`, "TOO_MANY_LOANS");

  const loan = await db.loan.create({
    data: {
      reference: loanReference(),
      borrowerId: actor.id,
      accountId: input.accountId,
      type: input.type,
      principal: input.amount,
      termMonths: input.termMonths,
      monthlyIncome: input.monthlyIncome,
      employmentStatus: input.employmentStatus,
      description: input.description,
    },
  });
  await notifyRoles(db, ["STAFF", "ADMIN"], {
    title: "New loan application",
    body: `${loan.reference}: ${formatMoney(loan.principal)} ${loan.type.toLowerCase()} loan over ${loan.termMonths} months.`,
    kind: "REVIEW",
  });
  return loan;
}

export type ListLoansQuery = { status?: LoanStatus; q?: string; page: number; pageSize: number };

export async function listLoans(db: Db, actor: Actor, q: ListLoansQuery) {
  const where: Prisma.LoanWhereInput = {
    status: q.status,
    ...(isBackOffice(actor) ? {} : { borrowerId: actor.id }),
    ...(q.q
      ? {
          OR: [
            { reference: { contains: q.q, mode: "insensitive" } },
            { borrower: { name: { contains: q.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.loan.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        borrower: { select: { id: true, name: true, email: true } },
        account: { select: { accountNumber: true } },
      },
    }),
    db.loan.count({ where }),
  ]);
  return { items, total };
}

export async function getLoan(db: Db, actor: Actor, id: string) {
  const loan = await db.loan.findUnique({
    where: { id },
    include: {
      borrower: { select: { id: true, name: true, email: true, phone: true, kycStatus: true, createdAt: true } },
      account: { select: { id: true, accountNumber: true, type: true, balance: true } },
      installments: { orderBy: { number: "asc" } },
      transactions: { orderBy: { createdAt: "desc" }, select: { id: true, reference: true, type: true, amount: true, status: true, createdAt: true } },
      notes: isBackOffice(actor) ? { orderBy: { createdAt: "desc" } } : false,
    },
  });
  if (!loan || (!isBackOffice(actor) && loan.borrowerId !== actor.id)) throw notFound("Loan not found");

  let noteAuthors: Record<string, string> = {};
  if (loan.notes && loan.notes.length > 0) {
    const authors = await db.user.findMany({
      where: { id: { in: [...new Set(loan.notes.map((n) => n.authorId))] } },
      select: { id: true, name: true, role: true },
    });
    noteAuthors = Object.fromEntries(authors.map((a) => [a.id, `${a.name} (${a.role.toLowerCase()})`]));
  }
  const paid = loan.installments.filter((i) => i.status === "PAID");
  return {
    ...loan,
    notes: loan.notes?.map((n) => ({ ...n, authorName: noteAuthors[n.authorId] ?? "Unknown" })) ?? [],
    summary: {
      paidInstallments: paid.length,
      totalPaid: paid.reduce((sum, i) => sum + i.amount, 0n),
      nextInstallment: loan.installments.find((i) => i.status === "DUE") ?? null,
      debtToIncomeBps:
        loan.monthlyIncome > 0n && loan.monthlyPayment ? Number((loan.monthlyPayment * 10_000n) / loan.monthlyIncome) : null,
    },
  };
}

export async function addLoanNote(db: Db, actor: Actor, loanId: string, body: string) {
  requireRole(actor, "ADMIN", "STAFF");
  const loan = await db.loan.findUnique({ where: { id: loanId }, select: { id: true } });
  if (!loan) throw notFound("Loan not found");
  return db.loanNote.create({ data: { loanId, authorId: actor.id, body } });
}

/** Staff review step: PENDING -> UNDER_REVIEW and hand-off to an admin for the decision. */
export async function forwardLoan(db: Db, actor: Actor, loanId: string, note?: string) {
  requireRole(actor, "ADMIN", "STAFF");
  return db.$transaction(async (tx) => {
    const { count } = await tx.loan.updateMany({
      where: { id: loanId, status: "PENDING" },
      data: { status: "UNDER_REVIEW", forwardedById: actor.id, forwardedAt: new Date() },
    });
    if (count === 0) throw conflict("Only pending applications can be forwarded", "INVALID_LOAN_STATE");
    if (note) await tx.loanNote.create({ data: { loanId, authorId: actor.id, body: note } });
    const loan = await tx.loan.findUniqueOrThrow({ where: { id: loanId } });
    await notifyRoles(tx, ["ADMIN"], {
      title: "Loan forwarded for approval",
      body: `${loan.reference} (${formatMoney(loan.principal)}) is ready for a decision.`,
      kind: "REVIEW",
      link: `/admin/loans/${loan.id}`,
    });
    await notify(tx, loan.borrowerId, {
      title: "Loan application under review",
      body: `Your application ${loan.reference} is now under review.`,
      kind: "LOAN",
      link: `/customer/loans/${loan.id}`,
    });
    return loan;
  });
}

export type LoanDecisionInput =
  | { decision: "APPROVE"; interestRateBps?: number }
  | { decision: "REJECT"; reason: string };

/** Admin-only approval or rejection. Approval fixes the rate and repayment amount. */
export async function decideLoan(db: Db, actor: Actor, loanId: string, input: LoanDecisionInput) {
  requireRole(actor, "ADMIN");
  return db.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({ where: { id: loanId } });
    if (!loan) throw notFound("Loan not found");
    if (loan.borrowerId === actor.id) throw forbidden("You cannot decide on your own loan application");
    if (loan.status !== "PENDING" && loan.status !== "UNDER_REVIEW") {
      throw conflict("This application has already been decided", "INVALID_LOAN_STATE");
    }
    const now = new Date();
    if (input.decision === "REJECT") {
      const updated = await tx.loan.update({
        where: { id: loanId, status: loan.status },
        data: { status: "REJECTED", decidedById: actor.id, decidedAt: now, rejectionReason: input.reason },
      });
      await notify(tx, loan.borrowerId, {
        title: "Loan application rejected",
        body: `Your application ${loan.reference} was not approved. Reason: ${input.reason}`,
        kind: "LOAN",
        link: `/customer/loans/${loan.id}`,
      });
      return updated;
    }

    const rate = input.interestRateBps ?? DEFAULT_LOAN_RATES_BPS[loan.type];
    const schedule = buildSchedule(loan.principal, rate, loan.termMonths, now);
    const totalPayable = schedule.reduce((sum, i) => sum + i.amount, 0n);
    const updated = await tx.loan.update({
      where: { id: loanId, status: loan.status },
      data: {
        status: "APPROVED",
        interestRateBps: rate,
        monthlyPayment: schedule[0].amount,
        totalPayable,
        decidedById: actor.id,
        decidedAt: now,
      },
    });
    await notify(tx, loan.borrowerId, {
      title: "Loan approved",
      body: `Your loan ${loan.reference} for ${formatMoney(loan.principal)} was approved at ${(rate / 100).toFixed(2)}% APR. Funds will be disbursed shortly.`,
      kind: "LOAN",
      link: `/customer/loans/${loan.id}`,
    });
    return updated;
  });
}

/** Admin pays an approved loan into the borrower's account as a recorded LOAN_DISBURSEMENT and starts the schedule. */
export async function disburseLoan(db: Db, actor: Actor, loanId: string) {
  requireRole(actor, "ADMIN");
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Loan" WHERE id = ${loanId} FOR UPDATE`;
    if (!row) throw notFound("Loan not found");
    const loan = await tx.loan.findUniqueOrThrow({ where: { id: loanId } });
    if (loan.status !== "APPROVED" || loan.interestRateBps === null) {
      throw conflict("Only approved loans can be disbursed", "INVALID_LOAN_STATE");
    }
    const account = await lockAccount(tx, loan.accountId);
    assertCanCredit(account);

    const now = new Date();
    const txn = await tx.transaction.create({
      data: {
        reference: transactionReference(now),
        type: "LOAN_DISBURSEMENT",
        status: "COMPLETED",
        amount: loan.principal,
        description: `Disbursement of loan ${loan.reference}`,
        receiverAccountId: account.id,
        initiatedById: actor.id,
        loanId: loan.id,
        completedAt: now,
      },
    });
    await postEntry(tx, account.id, txn.id, "CREDIT", loan.principal);

    const schedule = buildSchedule(loan.principal, loan.interestRateBps, loan.termMonths, now);
    await tx.loanInstallment.createMany({ data: schedule.map((i) => ({ ...i, loanId: loan.id })) });
    const totalPayable = schedule.reduce((sum, i) => sum + i.amount, 0n);
    const updated = await tx.loan.update({
      where: { id: loan.id },
      data: { status: "ACTIVE", disbursedAt: now, totalPayable, outstanding: totalPayable, monthlyPayment: schedule[0].amount },
    });
    await notify(tx, loan.borrowerId, {
      title: "Loan disbursed",
      body: `${formatMoney(loan.principal)} from loan ${loan.reference} was credited to account ${account.accountNumber}.`,
      kind: "MONEY_IN",
      link: `/customer/loans/${loan.id}`,
    });
    return updated;
  });
}

export type RepayInput = { accountId: string; pin: string };

/** Customer pays the next due instalment from one of their accounts. */
export async function repayLoan(db: Db, actor: Actor, loanId: string, input: RepayInput) {
  requireRole(actor, "CUSTOMER");
  await verifyPin(db, actor.id, input.pin);
  const settings = await getSettings(db);

  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Loan" WHERE id = ${loanId} FOR UPDATE`;
    if (!row) throw notFound("Loan not found");
    const loan = await tx.loan.findUniqueOrThrow({ where: { id: loanId } });
    if (loan.borrowerId !== actor.id) throw notFound("Loan not found");
    if (loan.status !== "ACTIVE") throw conflict("Only active loans can be repaid", "INVALID_LOAN_STATE");
    const installment = await tx.loanInstallment.findFirst({
      where: { loanId, status: "DUE" },
      orderBy: { number: "asc" },
    });
    if (!installment) throw conflict("This loan has no outstanding instalments", "INVALID_LOAN_STATE");

    const account = await lockAccount(tx, input.accountId);
    if (account.ownerId !== actor.id) throw notFound("Account not found");
    assertCanDebit(account);
    assertDebitAllowed({
      balance: account.balance,
      amount: installment.amount,
      fee: 0n,
      minimumBalance: settings.minimumBalance,
      singleLimit: account.singleTxnLimit ?? settings.maxSingleTransaction,
    });

    const now = new Date();
    const txn = await tx.transaction.create({
      data: {
        reference: transactionReference(now),
        type: "LOAN_REPAYMENT",
        status: "COMPLETED",
        amount: installment.amount,
        description: `Instalment ${installment.number}/${loan.termMonths} of loan ${loan.reference}`,
        senderAccountId: account.id,
        initiatedById: actor.id,
        loanId: loan.id,
        completedAt: now,
      },
    });
    await postEntry(tx, account.id, txn.id, "DEBIT", installment.amount);
    await tx.loanInstallment.update({
      where: { id: installment.id },
      data: { status: "PAID", paidAt: now, transactionId: txn.id },
    });
    const outstanding = loan.outstanding - installment.amount;
    const finished = installment.number === loan.termMonths;
    const updated = await tx.loan.update({
      where: { id: loan.id },
      data: {
        outstanding: outstanding > 0n && !finished ? outstanding : 0n,
        status: finished ? "COMPLETED" : "ACTIVE",
        completedAt: finished ? now : null,
      },
    });
    await notify(tx, actor.id, {
      title: finished ? "Loan fully repaid" : "Loan repayment received",
      body: finished
        ? `Congratulations, loan ${loan.reference} is fully repaid.`
        : `Instalment ${installment.number} of ${formatMoney(installment.amount)} paid for loan ${loan.reference}.`,
      kind: "LOAN",
      link: `/customer/loans/${loan.id}`,
    });
    return { loan: updated, transaction: txn };
  });
}
