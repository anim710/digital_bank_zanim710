"use client";

import type { Account } from "@/lib/types";
import { useAppDispatch, useAppSelector } from "@/store";
import { selectAccount } from "./accountsSlice";
import { Select } from "@/components/ui/form";
import { humanize } from "@/lib/format";

/** Switches every figure on the dashboard between one account and all accounts (state lives in Redux). */
export function AccountSwitcher({ accounts }: { accounts: Account[] }) {
  const dispatch = useAppDispatch();
  const selected = useAppSelector((s) => s.accounts.selectedAccountId);
  if (accounts.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span className="hidden sm:inline">Viewing</span>
      <Select value={selected} onChange={(e) => dispatch(selectAccount(e.target.value))} className="w-56" aria-label="Select account">
        <option value="all">All accounts</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {humanize(a.type)} ·· {a.accountNumber.slice(-4)}
          </option>
        ))}
      </Select>
    </label>
  );
}
