"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Pencil, Search, Snowflake, Sun } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useGetAccountsQuery, useUpdateAccountMutation, type UpdateAccountBody } from "./accountsApi";
import { centsToDecimal, formatMoney, isValidMoneyInput } from "@/lib/money";
import { formatAccountNumber, humanize } from "@/lib/format";
import type { Account, AccountStatus, AccountType } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Pagination, Table, Td, Th, Tr } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

type EditState = { account: Account; nickname: string; type: AccountType; status: AccountStatus; dailyLimit: string; singleTxnLimit: string };

export function AdminAccountsPage() {
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [q, setQ] = useState(search);
  const [type, setType] = useState<AccountType | "">("");
  const [status, setStatus] = useState<AccountStatus | "">("");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [freeze, setFreeze] = useState<Account | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { data, error: loadError, isLoading, refetch } = useGetAccountsQuery({ q, type: type || undefined, status: status || undefined, page, pageSize: 15 });
  const [update, updateState] = useUpdateAccountMutation();

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const openEdit = (a: Account) =>
    setEdit({
      account: a,
      nickname: a.nickname ?? "",
      type: a.type,
      status: a.status,
      dailyLimit: a.dailyLimit === null ? "" : centsToDecimal(a.dailyLimit),
      singleTxnLimit: a.singleTxnLimit === null ? "" : centsToDecimal(a.singleTxnLimit),
    });

  const save = async () => {
    if (!edit) return;
    for (const v of [edit.dailyLimit, edit.singleTxnLimit]) {
      if (v && !isValidMoneyInput(v)) return setError("Limits must be amounts like 5000.00, or empty for the bank default");
    }
    const body: UpdateAccountBody = {
      nickname: edit.nickname || null,
      type: edit.type,
      status: edit.status,
      dailyLimit: edit.dailyLimit || null,
      singleTxnLimit: edit.singleTxnLimit || null,
    };
    if (!("error" in (await update({ id: edit.account.id, body })))) {
      dispatch(pushToast({ tone: "success", title: "Account updated" }));
      setEdit(null);
      setError(null);
    }
  };

  const toggleFreeze = async () => {
    if (!freeze) return;
    const next = freeze.status === "FROZEN" ? "ACTIVE" : "FROZEN";
    if (!("error" in (await update({ id: freeze.id, body: { status: next } })))) {
      dispatch(pushToast({ tone: "success", title: next === "FROZEN" ? "Account frozen" : "Account unfrozen" }));
      setFreeze(null);
    }
  };

  return (
    <div>
      <PageHeader title="Bank accounts" description="Every account in the bank. Freeze, update details or set per-account limits." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Account number or holder name" className="pl-9" aria-label="Search accounts" />
          </div>
          <Select value={type} onChange={(e) => { setType(e.target.value as AccountType | ""); setPage(1); }} className="w-40" aria-label="Type">
            <option value="">All types</option>
            <option value="SAVINGS">Savings</option>
            <option value="CURRENT">Current</option>
            <option value="BUSINESS">Business</option>
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value as AccountStatus | ""); setPage(1); }} className="w-40" aria-label="Status">
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="FROZEN">Frozen</option>
            <option value="CLOSED">Closed</option>
          </Select>
        </div>
        {isLoading ? (
          <TableSkeleton />
        ) : loadError ? (
          <ErrorState error={loadError} onRetry={refetch} />
        ) : data && data.items.length ? (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Account</Th>
                  <Th>Holder</Th>
                  <Th>Type</Th>
                  <Th className="text-right">Balance</Th>
                  <Th>Limits (daily / single)</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <Tr key={a.id}>
                    <Td className="font-mono text-xs">{formatAccountNumber(a.accountNumber)}</Td>
                    <Td>
                      <Link href={`/admin/customers/${a.ownerId}`} className="font-medium hover:text-brand">
                        {a.owner?.name}
                      </Link>
                    </Td>
                    <Td>{humanize(a.type)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(a.balance)}</Td>
                    <Td className="text-xs text-muted">
                      {a.dailyLimit === null ? "Default" : formatMoney(a.dailyLimit)} / {a.singleTxnLimit === null ? "Default" : formatMoney(a.singleTxnLimit)}
                    </Td>
                    <Td>
                      <StatusBadge status={a.status} />
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-2">
                        {a.status !== "CLOSED" && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setFreeze(a)} icon={a.status === "FROZEN" ? <Sun className="size-3.5" /> : <Snowflake className="size-3.5" />}>
                              {a.status === "FROZEN" ? "Unfreeze" : "Freeze"}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(a)} aria-label={`Edit account ${a.accountNumber}`}>
                              <Pencil className="size-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No accounts found" description="Accounts are opened from a customer's profile." />
        )}
      </Card>

      <ConfirmDialog
        open={freeze !== null}
        onClose={() => setFreeze(null)}
        onConfirm={toggleFreeze}
        loading={updateState.isLoading}
        tone={freeze?.status === "FROZEN" ? "primary" : "danger"}
        title={freeze?.status === "FROZEN" ? "Unfreeze account?" : "Freeze account?"}
        description={freeze?.status === "FROZEN" ? "The account can send and receive money again." : "No money can move in or out until the account is unfrozen. The customer is notified."}
        confirmLabel={freeze?.status === "FROZEN" ? "Unfreeze" : "Freeze account"}
      />

      <ConfirmDialog open={edit !== null} onClose={() => setEdit(null)} onConfirm={save} loading={updateState.isLoading} title="Update account" confirmLabel="Save changes" description={edit ? formatAccountNumber(edit.account.accountNumber) : undefined}>
        {edit && (
          <div className="space-y-4">
            <Field label="Nickname">{(p) => <Input {...p} value={edit.nickname} maxLength={40} onChange={(e) => setEdit({ ...edit, nickname: e.target.value })} />}</Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Type">
                {(p) => (
                  <Select {...p} value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as AccountType })}>
                    <option value="SAVINGS">Savings</option>
                    <option value="CURRENT">Current</option>
                    <option value="BUSINESS">Business</option>
                  </Select>
                )}
              </Field>
              <Field label="Status">
                {(p) => (
                  <Select {...p} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as AccountStatus })}>
                    <option value="ACTIVE">Active</option>
                    <option value="FROZEN">Frozen</option>
                    <option value="CLOSED">Closed (zero balance only)</option>
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Daily transfer limit" hint="Leave empty to use the bank default">
              {(p) => <MoneyInput {...p} value={edit.dailyLimit} onChange={(v) => setEdit({ ...edit, dailyLimit: v })} />}
            </Field>
            <Field label="Single transaction limit" hint="Leave empty to use the bank default" error={error ?? undefined}>
              {(p) => <MoneyInput {...p} value={edit.singleTxnLimit} onChange={(v) => setEdit({ ...edit, singleTxnLimit: v })} />}
            </Field>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
