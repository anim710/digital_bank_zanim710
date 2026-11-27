const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
const dateOnly = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));
/** "2026-03" -> "Mar" */
export const formatMonth = (yyyyMm: string) => monthShort.format(new Date(`${yyyyMm}-01T00:00:00Z`));

export const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((w, i) => (i === 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");

export const formatRate = (bps: number | null) => (bps === null ? "-" : `${(bps / 100).toFixed(2)}%`);

/** Groups a 10-digit account number for readability: 40 1234 5678 */
export const formatAccountNumber = (n: string) => n.replace(/^(\d{2})(\d{4})(\d{4})$/, "$1 $2 $3");

export function todayIso(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}
