import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { Db } from "../db";
import { requireRole, type Actor } from "../authz";
import { notFound } from "../errors";

const MONTHS = 12;

function monthKeys(count = MONTHS): string[] {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

function windowStart(count = MONTHS): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1), 1));
}

type MonthRow = { month: string; type: string; count: bigint; total: bigint | null };

/** Bank-wide overview for admin (and the subset staff uses). Every number comes from live data. */
export async function bankOverview(db: Db, actor: Actor) {
  requireRole(actor, "ADMIN", "STAFF");
  const since = windowStart();
  const [
    customers,
    accounts,
    balance,
    deposits,
    withdrawals,
    transactionCount,
    pendingLoans,
    pendingRequests,
    flagged,
    monthly,
    accountTypes,
    loanStatuses,
    newAccounts,
  ] = await Promise.all([
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.account.count(),
    db.account.aggregate({ _sum: { balance: true } }),
    db.transaction.aggregate({ _sum: { amount: true }, _count: true, where: { type: "DEPOSIT", status: "COMPLETED" } }),
    db.transaction.aggregate({ _sum: { amount: true }, _count: true, where: { type: "WITHDRAWAL", status: "COMPLETED" } }),
    db.transaction.count({ where: { status: { not: "FAILED" } } }),
    db.loan.count({ where: { status: { in: ["PENDING", "UNDER_REVIEW"] } } }),
    db.depositWithdrawalRequest.count({ where: { status: "PENDING" } }),
    db.transaction.count({ where: { flagged: true } }),
    db.$queryRaw<MonthRow[]>`
      SELECT to_char(date_trunc('month', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM') AS month,
             type::text AS type, count(*) AS count, sum(amount) AS total
      FROM "Transaction"
      WHERE status IN ('COMPLETED', 'REVERSED') AND "createdAt" >= ${since}
      GROUP BY 1, 2`,
    db.account.groupBy({ by: ["type"], _count: { _all: true }, _sum: { balance: true } }),
    db.loan.groupBy({ by: ["status"], _count: { _all: true } }),
    db.$queryRaw<{ month: string; count: bigint }[]>`
      SELECT to_char(date_trunc('month', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM') AS month, count(*) AS count
      FROM "Account" WHERE "createdAt" >= ${since} GROUP BY 1`,
  ]);

  const series = monthKeys().map((month) => {
    const rows = monthly.filter((r) => r.month === month);
    const sumOf = (type: string) => Number(rows.find((r) => r.type === type)?.total ?? 0n);
    return {
      month,
      volume: rows.reduce((s, r) => s + Number(r.total ?? 0n), 0),
      transactions: rows.reduce((s, r) => s + Number(r.count), 0),
      deposits: sumOf("DEPOSIT"),
      withdrawals: sumOf("WITHDRAWAL"),
      transfers: sumOf("TRANSFER"),
      newAccounts: Number(newAccounts.find((r) => r.month === month)?.count ?? 0n),
    };
  });

  return {
    totals: {
      customers,
      accounts,
      balance: balance._sum.balance ?? 0n,
      deposits: deposits._sum.amount ?? 0n,
      depositCount: deposits._count,
      withdrawals: withdrawals._sum.amount ?? 0n,
      withdrawalCount: withdrawals._count,
      transactions: transactionCount,
      pendingLoans,
      pendingRequests,
      flagged,
    },
    monthly: series,
    accountDistribution: accountTypes.map((a) => ({ type: a.type, count: a._count._all, balance: a._sum.balance ?? 0n })),
    loanStatuses: loanStatuses.map((l) => ({ status: l.status, count: l._count._all })),
  };
}

/** Personal dashboard. `accountId` narrows every figure to one account (account switcher). */
export async function customerOverview(db: Db, actor: Actor, accountId?: string) {
  requireRole(actor, "CUSTOMER");
  const accounts = await db.account.findMany({ where: { ownerId: actor.id }, orderBy: { createdAt: "asc" } });
  if (accountId && !accounts.some((a) => a.id === accountId)) throw notFound("Account not found");
  const scope = accountId ? [accountId] : accounts.map((a) => a.id);
  const since = windowStart();
  const ids = scope.length > 0 ? Prisma.join(scope) : Prisma.join([""]);

  const [deposits, withdrawals, recent, loans, spending, depositSeries, distribution] = await Promise.all([
    db.transaction.aggregate({
      _sum: { amount: true },
      where: { type: "DEPOSIT", status: "COMPLETED", receiverAccountId: { in: scope } },
    }),
    db.transaction.aggregate({
      _sum: { amount: true },
      where: { type: "WITHDRAWAL", status: "COMPLETED", senderAccountId: { in: scope } },
    }),
    db.transaction.findMany({
      where: { OR: [{ senderAccountId: { in: scope } }, { receiverAccountId: { in: scope } }] },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        sender: { select: { accountNumber: true, owner: { select: { name: true } } } },
        receiver: { select: { accountNumber: true, owner: { select: { name: true } } } },
      },
    }),
    db.loan.findMany({
      where: { borrowerId: actor.id, status: { in: ["ACTIVE", "APPROVED", "PENDING", "UNDER_REVIEW"] } },
      orderBy: { createdAt: "desc" },
      include: { installments: { where: { status: "DUE" }, orderBy: { number: "asc" }, take: 1 } },
    }),
    // Spending = money leaving the scoped accounts to anywhere outside the scope (own-account moves excluded).
    db.$queryRaw<{ month: string; total: bigint }[]>`
      SELECT to_char(date_trunc('month', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM') AS month, sum(amount + fee) AS total
      FROM "Transaction"
      WHERE status = 'COMPLETED' AND "createdAt" >= ${since}
        AND "senderAccountId" IN (${ids})
        AND ("receiverAccountId" IS NULL OR "receiverAccountId" NOT IN (${ids}))
      GROUP BY 1`,
    db.$queryRaw<{ month: string; total: bigint }[]>`
      SELECT to_char(date_trunc('month', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM') AS month, sum(amount) AS total
      FROM "Transaction"
      WHERE status = 'COMPLETED' AND type = 'DEPOSIT' AND "createdAt" >= ${since} AND "receiverAccountId" IN (${ids})
      GROUP BY 1`,
    db.$queryRaw<{ type: string; count: bigint; total: bigint }[]>`
      SELECT type::text AS type, count(*) AS count, sum(amount) AS total
      FROM "Transaction"
      WHERE status = 'COMPLETED' AND ("senderAccountId" IN (${ids}) OR "receiverAccountId" IN (${ids}))
      GROUP BY 1`,
  ]);

  const scoped = accounts.filter((a) => scope.includes(a.id));
  const ownIds = new Set(scope);
  return {
    accounts,
    totals: {
      balance: scoped.reduce((s, a) => s + a.balance, 0n),
      deposits: deposits._sum.amount ?? 0n,
      withdrawals: withdrawals._sum.amount ?? 0n,
      activeLoans: loans.filter((l) => l.status === "ACTIVE").length,
      loanOutstanding: loans.reduce((s, l) => s + l.outstanding, 0n),
    },
    recent: recent.map((t) => ({
      ...t,
      direction:
        t.senderAccountId && ownIds.has(t.senderAccountId)
          ? t.receiverAccountId && ownIds.has(t.receiverAccountId)
            ? "INTERNAL"
            : "OUT"
          : "IN",
      flagged: false,
      flagReason: null,
    })),
    loans: loans.map(({ installments, ...l }) => ({ ...l, nextInstallment: installments[0] ?? null })),
    monthly: monthKeys().map((month) => ({
      month,
      spending: Number(spending.find((r) => r.month === month)?.total ?? 0n),
      deposits: Number(depositSeries.find((r) => r.month === month)?.total ?? 0n),
    })),
    distribution: distribution.map((d) => ({ type: d.type, count: Number(d.count), total: d.total })),
  };
}
