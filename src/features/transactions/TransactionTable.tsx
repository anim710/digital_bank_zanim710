"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Flag, Repeat } from "lucide-react";
import type { Transaction } from "@/lib/types";
import { formatAccountNumber, formatDateTime, humanize } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { useAreaBase } from "@/lib/hooks";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Amount } from "@/components/ui/page";

/** Who is on the other side of the transaction, from the viewer's perspective. */
export function counterparty(t: Transaction): string {
  const other = t.direction === "IN" ? t.sender : t.receiver;
  if (other) return `${other.owner.name} · ${formatAccountNumber(other.accountNumber)}`;
  const cash: Record<string, string> = {
    DEPOSIT: "Cash deposit",
    WITHDRAWAL: "Cash withdrawal",
    LOAN_DISBURSEMENT: "Loan disbursement",
    LOAN_REPAYMENT: "Loan repayment",
  };
  return cash[t.type] ?? "-";
}

function parties(t: Transaction): string {
  const from = t.sender ? `${t.sender.owner.name} (${t.sender.accountNumber})` : "Bank";
  const to = t.receiver ? `${t.receiver.owner.name} (${t.receiver.accountNumber})` : "Bank";
  return `${from} → ${to}`;
}

function DirectionIcon({ t }: { t: Transaction }) {
  const Icon = t.direction === "IN" ? ArrowDownLeft : t.direction === "INTERNAL" ? Repeat : ArrowUpRight;
  const tone = t.direction === "IN" ? "bg-success-soft text-success" : "bg-surface-2 text-muted";
  return (
    <span className={`grid size-8 shrink-0 place-items-center rounded-full ${tone}`}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function TransactionTable({ items, backOffice }: { items: Transaction[]; backOffice: boolean }) {
  const base = useAreaBase();
  const href = (t: Transaction) => `${base}/transactions/${t.id}`;
  return (
    <>
      {/* Phones: stacked list. Tablets and up: full table. */}
      <ul className="divide-y divide-line md:hidden">
        {items.map((t) => (
          <li key={t.id}>
            <Link href={href(t)} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/50">
              <DirectionIcon t={t} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{backOffice ? humanize(t.type) : counterparty(t)}</p>
                <p className="truncate text-xs text-muted">
                  {t.reference} · {formatDateTime(t.createdAt)}
                </p>
              </div>
              <div className="text-right">
                <Amount cents={t.amount} direction={t.direction} className="block text-sm" />
                <StatusBadge status={t.status} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <Table>
          <thead>
            <tr>
              <Th>Transaction</Th>
              <Th>Type</Th>
              <Th>{backOffice ? "Parties" : "Counterparty"}</Th>
              <Th>Status</Th>
              <Th className="text-right">Amount</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((t) => (
              <Tr key={t.id}>
                <Td>
                  <Link href={href(t)} className="font-mono text-xs font-medium text-brand hover:underline">
                    {t.reference}
                  </Link>
                  <p className="text-xs text-muted">{formatDateTime(t.createdAt)}</p>
                </Td>
                <Td>
                  <div className="flex items-center gap-2">
                    {humanize(t.type)}
                    {t.flagged && (
                      <Badge tone="danger">
                        <Flag className="size-3" aria-hidden />
                        Flagged
                      </Badge>
                    )}
                  </div>
                </Td>
                <Td className="max-w-72 truncate text-muted">{backOffice ? parties(t) : counterparty(t)}</Td>
                <Td>
                  <StatusBadge status={t.status} />
                </Td>
                <Td className="text-right">
                  <Amount cents={t.amount} direction={t.direction} />
                  {t.fee > 0 && <p className="text-xs text-muted">fee {formatMoney(t.fee)}</p>}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
    </>
  );
}
