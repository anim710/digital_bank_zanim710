"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RotateCcw, Search } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { useGetTransactionsQuery } from "./transactionsApi";
import { resetFilters, setFilter, setPage } from "./transactionsSlice";
import { TransactionTable } from "./TransactionTable";
import { useGetAccountsQuery } from "@/features/accounts/accountsApi";
import { AccountSwitcher } from "@/features/accounts/AccountSwitcher";
import { useRole } from "@/lib/hooks";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { EmptyState, Pagination } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { humanize } from "@/lib/format";
import { TransactionStatus, TransactionType } from "@/generated/prisma/browser";

const PAGE_SIZE = 15;

export function TransactionsPage() {
  const dispatch = useAppDispatch();
  const role = useRole();
  const backOffice = role !== "CUSTOMER";
  const filters = useAppSelector((s) => s.transactions.filters);
  const selectedAccount = useAppSelector((s) => s.accounts.selectedAccountId);
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(filters.q);

  // Deep links such as ?flagged=true from the dashboard queue cards.
  const flaggedParam = searchParams.get("flagged");
  useEffect(() => {
    if (flaggedParam === "true") dispatch(setFilter({ key: "flagged", value: "true" }));
  }, [flaggedParam, dispatch]);

  // Debounce the reference search so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== filters.q) dispatch(setFilter({ key: "q", value: search }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search, filters.q, dispatch]);

  const { data: accounts } = useGetAccountsQuery({ pageSize: 50 }, { skip: backOffice });
  const { data, error, isLoading, isFetching, refetch } = useGetTransactionsQuery({
    ...filters,
    accountId: !backOffice && selectedAccount !== "all" ? selectedAccount : undefined,
    pageSize: PAGE_SIZE,
  });

  const update = (key: "type" | "status" | "from" | "to" | "flagged") => (e: { target: { value: string } }) =>
    dispatch(setFilter({ key, value: e.target.value }));

  return (
    <div>
      <PageHeader
        title="Transactions"
        description={backOffice ? "Search, filter and review every transaction in the bank." : "Your complete transaction history."}
        actions={!backOffice && accounts ? <AccountSwitcher accounts={accounts.items} /> : undefined}
      />
      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by transaction ID (TXN-...)" className="pl-9" aria-label="Search by transaction ID" />
          </div>
          <Select value={filters.type} onChange={update("type")} aria-label="Filter by type">
            <option value="">All types</option>
            {Object.values(TransactionType).map((t) => (
              <option key={t} value={t}>
                {humanize(t)}
              </option>
            ))}
          </Select>
          <Select value={filters.status} onChange={update("status")} aria-label="Filter by status">
            <option value="">All statuses</option>
            {Object.values(TransactionStatus).map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
          <Input type="date" value={filters.from} max={filters.to || undefined} onChange={update("from")} aria-label="From date" />
          <Input type="date" value={filters.to} min={filters.from || undefined} onChange={update("to")} aria-label="To date" />
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("");
              dispatch(resetFilters());
            }}
            icon={<RotateCcw className="size-4" />}
          >
            Reset
          </Button>
          {backOffice && (
            <label className="flex items-center gap-2 text-sm text-muted sm:col-span-2 lg:col-span-6">
              <input type="checkbox" checked={filters.flagged === "true"} onChange={(e) => dispatch(setFilter({ key: "flagged", value: e.target.checked ? "true" : "" }))} className="size-4 accent-[var(--brand)]" />
              Only show transactions flagged for review
            </label>
          )}
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data && data.items.length > 0 ? (
          <div className={isFetching ? "opacity-60 transition-opacity" : undefined}>
            <TransactionTable items={data.items} backOffice={backOffice} />
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={(p) => dispatch(setPage(p))} />
          </div>
        ) : (
          <EmptyState title="No transactions match" description="Try widening the date range or clearing filters." />
        )}
      </Card>
    </div>
  );
}
