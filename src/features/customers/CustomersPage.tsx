"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { useGetCustomersQuery } from "./customersApi";
import { useAreaBase } from "@/lib/hooks";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/format";
import type { KycStatus, UserStatus } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { EmptyState, Pagination, Table, Td, Th, Tr } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

export function CustomersPage() {
  const base = useAreaBase();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<UserStatus | "">("");
  const [kycStatus, setKyc] = useState<KycStatus | "">("");
  const [page, setPage] = useState(1);
  const { data, error, isLoading, isFetching, refetch } = useGetCustomersQuery({ q, status, kycStatus, page });

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Search customers by name, email, phone or account number."
        actions={<LinkButton href={`${base}/customers/new`} icon={<UserPlus className="size-4" />}>Register customer</LinkButton>}
      />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customers" className="pl-9" aria-label="Search customers" />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value as UserStatus | ""); setPage(1); }} className="w-40" aria-label="Profile status">
            <option value="">Any status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="BLOCKED">Blocked</option>
          </Select>
          <Select value={kycStatus} onChange={(e) => { setKyc(e.target.value as KycStatus | ""); setPage(1); }} className="w-44" aria-label="Verification status">
            <option value="">Any verification</option>
            <option value="PENDING">Verification pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </Select>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data && data.items.length ? (
          <div className={isFetching ? "opacity-60" : undefined}>
            <Table>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Phone</Th>
                  <Th>Accounts</Th>
                  <Th className="text-right">Total balance</Th>
                  <Th>Verification</Th>
                  <Th>Status</Th>
                  <Th>Joined</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <Link href={`${base}/customers/${c.id}`} className="font-medium text-fg hover:text-brand">
                        {c.name}
                      </Link>
                      <p className="text-xs text-muted">{c.email}</p>
                    </Td>
                    <Td className="text-muted">{c.phone ?? "-"}</Td>
                    <Td>{c.accountCount}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(c.totalBalance)}</Td>
                    <Td>
                      <StatusBadge status={c.kycStatus} />
                    </Td>
                    <Td>
                      <StatusBadge status={c.status} />
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(c.createdAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </div>
        ) : (
          <EmptyState title="No customers found" description="Try a different search or clear the filters." />
        )}
      </Card>
    </div>
  );
}
