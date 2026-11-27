"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useCreateRequestMutation, useGetRequestsQuery } from "./requestsApi";
import { useGetAccountsQuery } from "@/features/accounts/accountsApi";
import { newIdempotencyKey } from "@/store/api";
import { fieldErrors } from "@/lib/api-errors";
import { formatMoney, isValidMoneyInput, parseMoney } from "@/lib/money";
import { formatAccountNumber, formatDateTime, humanize } from "@/lib/format";
import type { RequestType } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Pagination, Table, Td, Th, Tr } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "@/components/ui/cn";

export function CustomerRequestsPage() {
  const dispatch = useAppDispatch();
  const [page, setPage] = useState(1);
  const { data: accounts } = useGetAccountsQuery({ pageSize: 50 });
  const { data, error, isLoading, refetch } = useGetRequestsQuery({ page });
  const [create, createState] = useCreateRequestMutation();

  const [type, setType] = useState<RequestType>("DEPOSIT");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [key, setKey] = useState(newIdempotencyKey);

  const active = accounts?.items.filter((a) => a.status === "ACTIVE") ?? [];

  const validate = () => {
    const next: Record<string, string> = {};
    if (!accountId) next.accountId = "Choose an account";
    if (!isValidMoneyInput(amount) || parseMoney(amount) <= 0n) next.amount = "Enter an amount like 250.00";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    const result = await create({ idempotencyKey: key, body: { accountId, type, amount, description: description || undefined } });
    setConfirming(false);
    if ("data" in result) {
      dispatch(pushToast({ tone: "success", title: "Request submitted", body: "A bank officer will review it shortly." }));
      setAmount("");
      setDescription("");
      setKey(newIdempotencyKey());
    } else {
      setErrors(fieldErrors(result.error));
    }
  };

  return (
    <div>
      <PageHeader title="Deposits & withdrawals" description="Request a cash deposit or withdrawal. Bank staff review every request before money moves." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader title="New request" />
          <form
            className="space-y-4 p-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (validate()) setConfirming(true);
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              {(["DEPOSIT", "WITHDRAWAL"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  aria-pressed={type === t}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium",
                    type === t ? "border-brand bg-brand-soft text-brand" : "border-line text-muted hover:text-fg",
                  )}
                >
                  {t === "DEPOSIT" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  {humanize(t)}
                </button>
              ))}
            </div>
            <Field label="Account" error={errors.accountId}>
              {(p) => (
                <Select {...p} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">Select an account</option>
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {humanize(a.type)} {formatAccountNumber(a.accountNumber)} · {formatMoney(a.balance)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Amount" error={errors.amount}>
              {(p) => <MoneyInput {...p} value={amount} onChange={setAmount} />}
            </Field>
            <Field label="Description (optional)" error={errors.description}>
              {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} placeholder="e.g. Salary cheque" />}
            </Field>
            <Button type="submit" className="w-full">
              Submit {type.toLowerCase()} request
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Your requests" />
          {isLoading ? (
            <TableSkeleton />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : data && data.items.length ? (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Requested</Th>
                    <Th>Type</Th>
                    <Th>Account</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <Tr key={r.id}>
                      <Td>
                        {formatDateTime(r.createdAt)}
                        <p className="font-mono text-xs text-muted">{r.transaction.reference}</p>
                      </Td>
                      <Td>{humanize(r.type)}</Td>
                      <Td className="font-mono text-xs">{formatAccountNumber(r.account.accountNumber)}</Td>
                      <Td>
                        <StatusBadge status={r.status} />
                        {r.reviewNote && <p className="mt-1 max-w-48 truncate text-xs text-muted" title={r.reviewNote}>{r.reviewNote}</p>}
                      </Td>
                      <Td className="text-right font-medium tabular-nums">{formatMoney(r.amount)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
            </>
          ) : (
            <EmptyState title="No requests yet" description="Submitted requests and their review status appear here." />
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={submit}
        loading={createState.isLoading}
        title={`Submit ${type.toLowerCase()} request?`}
        description={`${formatMoney(isValidMoneyInput(amount) ? Number(parseMoney(amount)) : 0)} will be ${type === "DEPOSIT" ? "credited to" : "withdrawn from"} your account once approved by the bank.`}
        confirmLabel="Submit request"
      />
    </div>
  );
}
