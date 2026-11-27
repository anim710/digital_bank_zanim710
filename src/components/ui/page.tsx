import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { formatMoney } from "@/lib/money";
import type { Direction } from "@/lib/types";
import { cn } from "./cn";

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Signed, colour-coded amount relative to the viewer (credit green, debit neutral). */
export function Amount({ cents, direction, className }: { cents: number; direction?: Direction; className?: string }) {
  const sign = direction === "IN" ? "+" : direction === "OUT" ? "-" : "";
  return (
    <span className={cn("font-medium tabular-nums", direction === "IN" ? "text-success" : "text-fg", className)}>
      {sign}
      {formatMoney(cents)}
    </span>
  );
}
