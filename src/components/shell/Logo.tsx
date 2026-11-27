export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--brand)" />
        <path d="M9 21.5h14M10.5 19v-6M16 19v-6M21.5 19v-6M8.5 11.5 16 7l7.5 4.5" stroke="var(--brand-fg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight">
        Corvane<span className="text-accent"> Bank</span>
      </span>
    </span>
  );
}
