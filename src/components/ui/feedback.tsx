import { CircleCheck, CircleX, Info } from "lucide-react";
import type { ReactNode } from "react";
import { errorMessage } from "@/lib/api-errors";
import { cn } from "./cn";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-2", className)} aria-hidden />;
}

const alertTones = {
  info: { box: "border-info/25 bg-info-soft text-info", Icon: Info },
  success: { box: "border-success/25 bg-success-soft text-success", Icon: CircleCheck },
  error: { box: "border-danger/25 bg-danger-soft text-danger", Icon: CircleX },
  warning: { box: "border-warning/25 bg-warning-soft text-warning", Icon: Info },
};

export function Alert({ tone = "info", title, children }: { tone?: keyof typeof alertTones; title?: string; children?: ReactNode }) {
  const { box, Icon } = alertTones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", box)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "text-fg/80")}>{children}</div>}
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="p-5">
      <Alert tone="error" title="Couldn't load this data">
        <p>{errorMessage(error)}</p>
        {onRetry && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </Alert>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-5">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
