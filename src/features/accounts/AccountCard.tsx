import Link from "next/link";
import { Building, PiggyBank, Wallet } from "lucide-react";
import type { Account, AccountType } from "@/lib/types";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, humanize } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";

const STYLE: Record<AccountType, { gradient: string; Icon: typeof Wallet }> = {
  SAVINGS: { gradient: "from-[#0b6b53] to-[#0a3f33]", Icon: PiggyBank },
  CURRENT: { gradient: "from-[#1c2f52] to-[#0d1830]", Icon: Wallet },
  BUSINESS: { gradient: "from-[#5b4520] to-[#2c2110]", Icon: Building },
};

/** Card-style account tile (the "account balance visualisation"). */
export function AccountCard({ account, href, selected }: { account: Account; href?: string; selected?: boolean }) {
  const { gradient, Icon } = STYLE[account.type];
  const body = (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white shadow-md transition-transform",
        gradient,
        href && "hover:-translate-y-0.5",
        selected && "ring-2 ring-accent ring-offset-2 ring-offset-bg",
      )}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/5" aria-hidden />
      <div className="flex items-start justify-between">
        <span className="flex items-center gap-2 text-sm font-medium text-white/85">
          <Icon className="size-4" aria-hidden />
          {account.nickname ?? `${humanize(account.type)} account`}
        </span>
        {account.status !== "ACTIVE" && <StatusBadge status={account.status} />}
      </div>
      <p className="mt-6 text-xs uppercase tracking-wider text-white/60">Available balance</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(account.balance)}</p>
      <p className="mt-4 font-mono text-sm tracking-[0.18em] text-white/80">{formatAccountNumber(account.accountNumber)}</p>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl">
      {body}
    </Link>
  ) : (
    body
  );
}
