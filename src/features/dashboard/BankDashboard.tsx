"use client";

import { Activity, ArrowDownLeft, ArrowUpRight, Flag, HandCoins, Inbox, Landmark, Receipt, Users, Wallet } from "lucide-react";
import { useGetBankOverviewQuery } from "./dashboardApi";
import { CountLineChart, Donut, MoneyAreaChart, MoneyBarChart } from "@/components/charts/Charts";
import { Card, CardHeader, StatCard } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { formatMoney } from "@/lib/money";

/** Admin analytics dashboard; staff get the same live data framed as a work queue. */
export function BankDashboard({ variant }: { variant: "admin" | "staff" }) {
  const { data, error, isLoading, refetch } = useGetBankOverviewQuery();
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    );
  }
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  const t = data.totals;
  const base = variant === "admin" ? "/admin" : "/staff";

  const queue = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <QueueCard label="Cash requests awaiting review" count={t.pendingRequests} href={`${base}/requests`} icon={<Inbox className="size-5" />} />
      <QueueCard label="Loan applications pending" count={t.pendingLoans} href={`${base}/loans`} icon={<HandCoins className="size-5" />} />
      <QueueCard label="Flagged transactions" count={t.flagged} href={`${base}/transactions?flagged=true`} icon={<Flag className="size-5" />} tone="danger" />
    </div>
  );

  if (variant === "staff") {
    return (
      <div className="space-y-6">
        <PageHeader title="Operations overview" description="Your review queues and today's banking activity." actions={<LinkButton href="/staff/customers/new" icon={<Users className="size-4" />}>Register customer</LinkButton>} />
        {queue}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Customers" value={t.customers.toLocaleString()} icon={<Users />} />
          <StatCard label="Accounts" value={t.accounts.toLocaleString()} icon={<Wallet />} tone="info" />
          <StatCard label="Transactions" value={t.transactions.toLocaleString()} icon={<Receipt />} tone="success" />
        </div>
        <Card>
          <CardHeader title="Monthly banking activity" description="Completed transactions and new accounts" />
          <div className="p-4">
            <CountLineChart data={data.monthly} series={[{ key: "transactions", label: "Transactions" }, { key: "newAccounts", label: "New accounts" }]} />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Bank overview" description="Live figures across every customer, account and transaction." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total bank balance" value={formatMoney(t.balance)} icon={<Landmark />} hint="Sum of all account balances" />
        <StatCard label="Registered customers" value={t.customers.toLocaleString()} icon={<Users />} tone="info" />
        <StatCard label="Bank accounts" value={t.accounts.toLocaleString()} icon={<Wallet />} tone="info" />
        <StatCard label="Total transactions" value={t.transactions.toLocaleString()} icon={<Activity />} tone="success" />
        <StatCard label="Total deposits" value={formatMoney(t.deposits)} icon={<ArrowDownLeft />} tone="success" hint={`${t.depositCount.toLocaleString()} deposits`} />
        <StatCard label="Total withdrawals" value={formatMoney(t.withdrawals)} icon={<ArrowUpRight />} tone="warning" hint={`${t.withdrawalCount.toLocaleString()} withdrawals`} />
        <StatCard label="Pending loan applications" value={t.pendingLoans} icon={<HandCoins />} tone="warning" />
        <StatCard label="Flagged transactions" value={t.flagged} icon={<Flag />} tone="danger" hint="Awaiting admin review" />
      </div>
      {queue}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Monthly transaction volume" description="Value of completed transactions" />
          <div className="p-4">
            <MoneyAreaChart data={data.monthly} series={[{ key: "volume", label: "Volume" }]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Deposits vs withdrawals" description="Approved cash movements per month" />
          <div className="p-4">
            <MoneyBarChart
              data={data.monthly}
              series={[
                { key: "deposits", label: "Deposits", color: "var(--chart-1)" },
                { key: "withdrawals", label: "Withdrawals", color: "var(--chart-2)" },
              ]}
            />
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Account distribution" description="Accounts by type" />
          <div className="p-5">
            <Donut data={data.accountDistribution.map((a) => ({ name: a.type, value: a.count }))} height={180} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Loan approval statistics" description="Applications by status" />
          <div className="p-5">
            <Donut data={data.loanStatuses.map((l) => ({ name: l.status, value: l.count }))} height={180} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Monthly banking activity" description="Transactions and new accounts" />
          <div className="p-4">
            <CountLineChart data={data.monthly} height={220} series={[{ key: "transactions", label: "Transactions" }, { key: "newAccounts", label: "New accounts" }]} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function QueueCard({ label, count, href, icon, tone = "brand" }: { label: string; count: number; href: string; icon: React.ReactNode; tone?: "brand" | "danger" }) {
  return (
    <a href={href} className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-brand/40">
      <span className={`grid size-11 place-items-center rounded-xl ${tone === "danger" ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand"}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-2xl font-semibold tabular-nums">{count}</p>
        <p className="truncate text-sm text-muted group-hover:text-fg">{label}</p>
      </div>
    </a>
  );
}
