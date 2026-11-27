"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { useGetLoansQuery } from "./loansApi";
import { setLoanPage, setLoanSearch, setLoanStatus } from "./loansSlice";
import { useAreaBase, useRole } from "@/lib/hooks";
import { formatMoney } from "@/lib/money";
import { formatDate, humanize } from "@/lib/format";
import { LoanStatus } from "@/generated/prisma/browser";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { EmptyState, Pagination, Table, Td, Th, Tr } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

export function LoansPage() {
  const dispatch = useAppDispatch();
  const role = useRole();
  const base = useAreaBase();
  const customer = role === "CUSTOMER";
  const filters = useAppSelector((s) => s.loans.filters);
  const [search, setSearch] = useState(filters.q);
  const { data, error, isLoading, refetch } = useGetLoansQuery({ ...filters, pageSize: 15 });

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== filters.q) dispatch(setLoanSearch(search));
    }, 300);
    return () => clearTimeout(timer);
  }, [search, filters.q, dispatch]);

  return (
    <div>
      <PageHeader
        title={customer ? "Your loans" : "Loan applications"}
        description={customer ? "Apply for credit, follow your applications and repay instalments." : "Review applications, add internal notes and track repayments."}
        actions={customer ? <LinkButton href="/customer/loans/apply" icon={<Plus className="size-4" />}>Apply for a loan</LinkButton> : undefined}
      />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          {!customer && (
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference or borrower" className="pl-9" aria-label="Search loans" />
            </div>
          )}
          <Select value={filters.status} onChange={(e) => dispatch(setLoanStatus(e.target.value as LoanStatus | ""))} className="w-48" aria-label="Filter by status">
            <option value="">All statuses</option>
            {Object.values(LoanStatus).map((s) => (
              <option key={s} value={s}>
                {humanize(s)}
              </option>
            ))}
          </Select>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data && data.items.length ? (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Reference</Th>
                  {!customer && <Th>Borrower</Th>}
                  <Th>Type</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Term</Th>
                  <Th className="text-right">Outstanding</Th>
                  <Th>Status</Th>
                  <Th>Applied</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((l) => (
                  <Tr key={l.id}>
                    <Td>
                      <Link href={`${base}/loans/${l.id}`} className="font-mono text-xs font-medium text-brand hover:underline">
                        {l.reference}
                      </Link>
                    </Td>
                    {!customer && <Td>{l.borrower?.name}</Td>}
                    <Td>{humanize(l.type)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(l.principal)}</Td>
                    <Td>{l.termMonths} mo</Td>
                    <Td className="text-right tabular-nums">{l.status === "ACTIVE" ? formatMoney(l.outstanding) : "-"}</Td>
                    <Td>
                      <StatusBadge status={l.status} />
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(l.createdAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={(p) => dispatch(setLoanPage(p))} />
          </>
        ) : (
          <EmptyState
            title="No loans found"
            description={customer ? "When you apply for a loan it will show up here." : "No applications match these filters."}
            action={customer ? <LinkButton href="/customer/loans/apply" size="sm">Apply now</LinkButton> : undefined}
          />
        )}
      </Card>
    </div>
  );
}
