"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";
import { useGetNotificationsQuery, useMarkReadMutation } from "@/features/notifications/notificationsApi";
import { formatDateTime } from "@/lib/format";
import { cn } from "../ui/cn";

const POLL_MS = 30_000;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const { data } = useGetNotificationsQuery({ page: 1, pageSize: 6 }, { pollingInterval: POLL_MS, skipPollingIfUnfocused: true });
  const [markRead] = useMarkReadMutation();
  const unread = data?.unread ?? 0;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-4.5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-30 cursor-default" aria-label="Close notifications" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold">Notifications</p>
              {unread > 0 && (
                <button className="text-xs font-medium text-brand hover:underline" onClick={() => markRead({ all: true })}>
                  Mark all read
                </button>
              )}
            </div>
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {data?.items.length ? (
                data.items.map((n) => (
                  <li key={n.id} className={cn("px-4 py-3", !n.read && "bg-brand-soft/40")}>
                    <p className="text-sm font-medium text-fg">{n.title}</p>
                    <p className="mt-0.5 text-xs text-muted">{n.body}</p>
                    <p className="mt-1 text-[11px] text-muted">{formatDateTime(n.createdAt)}</p>
                  </li>
                ))
              ) : (
                <li className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</li>
              )}
            </ul>
            <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2.5 text-center text-sm font-medium text-brand hover:bg-surface-2">
              View all notifications
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
