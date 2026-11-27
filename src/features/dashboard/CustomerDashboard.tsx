"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins, Wallet } from "lucide-react";
import { useAppSelector } from "@/store";
import { useGetCustomerOverviewQuery } from "./dashboardApi";
import { AccountCard } from "@/features/accounts/AccountCard";
import { AccountSwitcher } from "@/features/accounts/AccountSwitcher";
import { TransactionTable } from "@/features/transactions/TransactionTable";
import { Donut, MoneyAreaChart, MoneyBarChart } from "@/components/charts/Charts";
import { Card, CardHeader, DetailList, StatCard } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { EmptyState } from "@/components/ui/table";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, formatDate, humanize } from "@/lib/format";

export function CustomerDashboard() {
  const selected = useAppSelector((s) => s.accounts.selectedAccountId);
  const { data, error, isLoading, refetch } = useGetCustomerOverviewQuery(selected);

  if (isLoading) return <DashboardSkeleton />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;

  const scopedAccount = data.accounts.find((a) => a.id === selected);
  const visible = scopedAccount ? [scopedAccount] : data.accounts;
  const totalBalance = data.accounts.reduce((s, a) => s + a.balance, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Your money at a glance"
        description="Balances and activity across your Corvane accounts."
        actions={
          <>
            <AccountSwitcher accounts={data.accounts} />
            <LinkButton href="/customer/transfer" icon={<ArrowLeftRight className="size-4" />}>
              Transfer
            </LinkButton>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total balance" value={formatMoney(data.totals.balance)} icon={<Wallet />} hint={scopedAccount ? "Selected account" : `${data.accounts.length} accounts`} />
        <StatCard label="Total deposits" value={formatMoney(data.totals.deposits)} icon={<ArrowDownLeft />} tone="success" hint="Approved cash deposits" />
        <StatCard label="Total withdrawals" value={formatMoney(data.totals.withdrawals)} icon={<ArrowUpRight />} tone="warning" hint="Approved cash withdrawals" />
        <StatCard label="Active loans" value={data.totals.activeLoans} icon={<HandCoins />} tone="info" hint={`${formatMoney(data.totals.loanOutstanding)} outstanding`} />
      </div>

      {data.accounts.length === 0 ? (
        <Card>
          <EmptyState title="No accounts yet" description="Visit a branch or ask a staff member to open your first account." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((a) => (
            <AccountCard key={a.id} account={a} href={`/customer/accounts/${a.id}`} />
          ))}
        </div>
      )}

      {data.accounts.length > 1 && !scopedAccount && (
        <Card className="p-5">
          <p className="text-sm font-semibold">Balance distribution</p>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label="Share of balance per account">
            {data.accounts.map((a, i) => (
              <div key={a.id} style={{ width: `${totalBalance ? (a.balance / totalBalance) * 100 : 0}%`, background: `var(--chart-${(i % 6) + 1})` }} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
            {data.accounts.map((a, i) => (
              <li key={a.id} className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm" style={{ background: `var(--chart-${(i % 6) + 1})` }} />
                {humanize(a.type)} ·· {a.accountNumber.slice(-4)}: <span className="font-medium text-fg">{formatMoney(a.balance)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Monthly spending" description="Money leaving your accounts (transfers out, withdrawals, repayments)" />
          <div className="p-4">
            <MoneyBarChart data={data.monthly} series={[{ key: "spending", label: "Spending", color: "var(--chart-2)" }]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Monthly deposit history" description="Approved deposits over the last 12 months" />
          <div className="p-4">
            <MoneyAreaChart data={data.monthly} series={[{ key: "deposits", label: "Deposits" }]} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent transactions" action={<LinkButton href="/customer/transactions" variant="ghost" size="sm">View all</LinkButton>} />
          {data.recent.length ? <TransactionTable items={data.recent} backOffice={false} /> : <EmptyState title="No transactions yet" />}
        </Card>
        <Card>
          <CardHeader title="Transaction distribution" description="Completed transactions by type" />
          <div className="p-5">
            {data.distribution.length ? (
              <Donut data={data.distribution.map((d) => ({ name: d.type, value: d.count }))} height={180} />
            ) : (
              <p className="py-8 text-center text-sm text-muted">No completed transactions yet.</p>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Active loans" action={<LinkButton href="/customer/loans" variant="ghost" size="sm">Manage</LinkButton>} />
          {data.loans.length ? (
            <ul className="divide-y divide-line">
              {data.loans.map((l) => (
                <li key={l.id}>
                  <Link href={`/customer/loans/${l.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2/50">
                    <div>
                      <p className="text-sm font-medium">
                        {humanize(l.type)} loan · {formatMoney(l.principal)}
                      </p>
                      <p className="text-xs text-muted">
                        {l.nextInstallment ? `Next payment ${formatMoney(l.nextInstallment.amount)} due ${formatDate(l.nextInstallment.dueDate)}` : l.reference}
                      </p>
                    </div>
                    <StatusBadge status={l.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No active loans" action={<LinkButton href="/customer/loans/apply" size="sm">Apply for a loan</LinkButton>} />
          )}
        </Card>
        <Card>
          <CardHeader title="Account information" />
          {scopedAccount ? (
            <DetailList
              items={[
                ["Account number", <span key="n" className="font-mono">{formatAccountNumber(scopedAccount.accountNumber)}</span>],
                ["Account type", humanize(scopedAccount.type)],
                ["Status", <StatusBadge key="s" status={scopedAccount.status} />],
                ["Currency", scopedAccount.currency],
                ["Opened", formatDate(scopedAccount.createdAt)],
              ]}
            />
          ) : (
            <DetailList
              items={data.accounts.map((a) => [
                `${humanize(a.type)} account`,
                <span key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono">{formatAccountNumber(a.accountNumber)}</span>
                  <StatusBadge status={a.status} />
                </span>,
              ])}
            />
          )}
        </Card>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
