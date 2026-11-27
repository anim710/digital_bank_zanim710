"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { useGetAccountQuery } from "./accountsApi";
import { AccountCard } from "./AccountCard";
import { useGetSettingsQuery } from "@/features/settings/settingsApi";
import { useGetTransactionsQuery } from "@/features/transactions/transactionsApi";
import { TransactionTable } from "@/features/transactions/TransactionTable";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, formatDate, humanize, todayIso } from "@/lib/format";
import { Card, CardHeader, DetailList } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { EmptyState, Pagination } from "@/components/ui/table";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

export function AccountDetailPage({ id }: { id: string }) {
  const { data: account, error, isLoading, refetch } = useGetAccountQuery(id);
  const { data: settings } = useGetSettingsQuery();
  const [page, setPage] = useState(1);
  const { data: txns } = useGetTransactionsQuery({ accountId: id, page, pageSize: 10 });
  const [from, setFrom] = useState(todayIso(-30));
  const [to, setTo] = useState(todayIso());

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !account) return <ErrorState error={error} onRetry={refetch} />;

  const statementUrl = (format: "csv" | "pdf") => `/api/v1/accounts/${id}/statement?format=${format}&from=${from}&to=${to}`;
  const validRange = Boolean(from && to && from <= to);

  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/customer/accounts", label: "Accounts" }} title={account.nickname ?? `${humanize(account.type)} account`} description={formatAccountNumber(account.accountNumber)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <AccountCard account={account} />
        <Card className="lg:col-span-2">
          <CardHeader title="Account details" />
          <DetailList
            items={[
              ["Account number", <span key="n" className="font-mono">{formatAccountNumber(account.accountNumber)}</span>],
              ["Account type", humanize(account.type)],
              ["Available balance", formatMoney(account.balance)],
              ["Status", <StatusBadge key="s" status={account.status} />],
              ["Daily transfer limit", formatMoney(account.dailyLimit ?? settings?.dailyTransferLimit ?? 0)],
              ["Single transaction limit", formatMoney(account.singleTxnLimit ?? settings?.maxSingleTransaction ?? 0)],
              ["Opened", formatDate(account.createdAt)],
            ]}
          />
        </Card>
      </div>

      <Card>
        <CardHeader title="Download statement" description="Every ledger entry with running balance, as PDF or CSV (max one year)." />
        <div className="flex flex-wrap items-end gap-4 p-5">
          <Field label="From">{(p) => <Input {...p} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />}</Field>
          <Field label="To">{(p) => <Input {...p} type="date" value={to} min={from} max={todayIso()} onChange={(e) => setTo(e.target.value)} />}</Field>
          <a
            href={validRange ? statementUrl("pdf") : undefined}
            aria-disabled={!validRange}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            <FileDown className="size-4" aria-hidden /> PDF statement
          </a>
          <a
            href={validRange ? statementUrl("csv") : undefined}
            aria-disabled={!validRange}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface-2 aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            <FileSpreadsheet className="size-4" aria-hidden /> CSV export
          </a>
        </div>
      </Card>

      <Card>
        <CardHeader title="Recent activity" />
        {txns && txns.items.length ? (
          <>
            <TransactionTable items={txns.items} backOffice={false} />
            <Pagination page={txns.page} totalPages={txns.totalPages} total={txns.total} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No transactions on this account yet" />
        )}
      </Card>
    </div>
  );
}
