import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export function Card({ className, ...rest }: ComponentProps<"section">) {
  return <section className={cn("rounded-xl border border-line bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]", className)} {...rest} />;
}

export function CardHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

type StatCardProps = { label: string; value: ReactNode; icon?: ReactNode; hint?: ReactNode; tone?: "brand" | "success" | "warning" | "danger" | "info" };

const toneRing: Record<NonNullable<StatCardProps["tone"]>, string> = {
  brand: "bg-brand-soft text-brand",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function StatCard({ label, value, icon, hint, tone = "brand" }: StatCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        {icon && <span className={cn("grid size-8 place-items-center rounded-lg [&>svg]:size-4", toneRing[tone])}>{icon}</span>}
      </div>
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-fg">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function DetailList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[minmax(0,10rem)_1fr] gap-3 px-5 py-3 text-sm">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words font-medium text-fg">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
