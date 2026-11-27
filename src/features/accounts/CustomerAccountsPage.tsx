"use client";

import { useGetAccountsQuery } from "./accountsApi";
import { AccountCard } from "./AccountCard";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/table";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";

export function CustomerAccountsPage() {
  const { data, error, isLoading, refetch } = useGetAccountsQuery({ pageSize: 50 });
  return (
    <div>
      <PageHeader title="Your accounts" description="Select an account for details, limits and statements." />
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data && data.items.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((a) => (
            <AccountCard key={a.id} account={a} href={`/customer/accounts/${a.id}`} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No accounts yet" description="Ask a bank officer to open your first account." />
        </Card>
      )}
    </div>
  );
}
