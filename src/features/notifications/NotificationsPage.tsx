"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCheck } from "lucide-react";
import { useGetNotificationsQuery, useMarkReadMutation } from "./notificationsApi";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState, Pagination } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";

const KIND_TONE = { MONEY_IN: "success", TRANSFER: "brand", REQUEST: "info", LOAN: "warning", SECURITY: "danger", REVIEW: "info" } as const;

export function NotificationsPage() {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetNotificationsQuery({ page, pageSize: 20 });
  const [markRead, markState] = useMarkReadMutation();

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Account activity, approvals and security messages (including one-time verification codes)."
        actions={
          data && data.unread > 0 ? (
            <Button variant="secondary" icon={<CheckCheck className="size-4" />} loading={markState.isLoading} onClick={() => markRead({ all: true })}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      <Card>
        {isLoading ? (
          <TableSkeleton />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data && data.items.length ? (
          <>
            <ul className="divide-y divide-line">
              {data.items.map((n) => {
                const body = (
                  <div className={cn("flex gap-4 px-5 py-4", !n.read && "bg-brand-soft/30")}>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand")} aria-label={n.read ? undefined : "Unread"} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{n.title}</p>
                        <Badge tone={KIND_TONE[n.kind as keyof typeof KIND_TONE] ?? "neutral"}>{n.kind.replace("_", " ").toLowerCase()}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted">{n.body}</p>
                      <p className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id} onClick={() => !n.read && markRead({ ids: [n.id] })}>
                    {n.link ? (
                      <Link href={n.link} className="block hover:bg-surface-2/50">
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No notifications" description="We'll let you know when money moves or a request is reviewed." />
        )}
      </Card>
    </div>
  );
}
