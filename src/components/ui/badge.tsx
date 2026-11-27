import { humanize } from "@/lib/format";
import { cn } from "./cn";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  brand: "bg-brand-soft text-brand",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

// One mapping for every status enum in the system, so a status always looks the same everywhere.
const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: "success",
  COMPLETED: "success",
  APPROVED: "success",
  VERIFIED: "success",
  PAID: "success",
  PENDING: "warning",
  UNDER_REVIEW: "info",
  DUE: "neutral",
  FROZEN: "info",
  INACTIVE: "neutral",
  CLOSED: "neutral",
  FAILED: "danger",
  REJECTED: "danger",
  BLOCKED: "danger",
  REVERSED: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <Badge tone={tone}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {humanize(status)}
    </Badge>
  );
}
