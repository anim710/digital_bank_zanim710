"use client";

import { useState } from "react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useGetSettingsQuery, useUpdateSettingsMutation, type SettingsBody } from "./settingsApi";
import { fieldErrors } from "@/lib/api-errors";
import { centsToDecimal, isValidMoneyInput } from "@/lib/money";
import { formatDateTime } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, MoneyInput } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";

const FIELDS: { key: keyof SettingsBody; label: string; hint: string }[] = [
  { key: "dailyTransferLimit", label: "Daily transfer limit", hint: "Total a customer can transfer out of one account per day (UTC)." },
  { key: "maxSingleTransaction", label: "Maximum single transaction", hint: "Largest single transfer, withdrawal or repayment." },
  { key: "minimumBalance", label: "Minimum account balance", hint: "Debits can never take a balance below this amount." },
  { key: "transferFee", label: "Transfer fee", hint: "Charged on transfers to other customers. Own-account moves are free." },
  { key: "otpThreshold", label: "2FA threshold", hint: "Transfers at or above this amount need a one-time code." },
  { key: "largeTxnThreshold", label: "Large transaction alert", hint: "Transactions at or above this amount are flagged for review." },
];

function toForm(s: Settings): SettingsBody {
  return Object.fromEntries(FIELDS.map(({ key }) => [key, centsToDecimal(s[key])])) as SettingsBody;
}

function SettingsForm({ initial, updatedAt }: { initial: SettingsBody; updatedAt: string }) {
  const dispatch = useAppDispatch();
  const [update, state] = useUpdateSettingsMutation();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    for (const { key } of FIELDS) if (!isValidMoneyInput(form[key])) next[key] = "Enter an amount like 1000.00";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    const result = await update(form);
    setConfirming(false);
    if ("data" in result) dispatch(pushToast({ tone: "success", title: "Limits updated", body: "New limits apply to the next transaction." }));
    else setErrors(fieldErrors(result.error));
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader title="Transaction limits & fees" description={`Last updated ${formatDateTime(updatedAt)}`} />
      <form
        noValidate
        className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (validate()) setConfirming(true);
        }}
      >
        {FIELDS.map(({ key, label, hint }) => (
          <Field key={key} label={label} hint={hint} error={errors[key]}>
            {(p) => <MoneyInput {...p} value={form[key]} onChange={(v) => setForm((f) => ({ ...f, [key]: v }))} />}
          </Field>
        ))}
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit">Save changes</Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={save}
        loading={state.isLoading}
        title="Apply new bank-wide limits?"
        description="Changes take effect immediately for every customer. Per-account overrides still take precedence."
        confirmLabel="Apply limits"
      />
    </Card>
  );
}

export function AdminSettingsPage() {
  const { data, error, isLoading, refetch } = useGetSettingsQuery();
  return (
    <div>
      <PageHeader title="Limits & fees" description="Bank-wide financial settings. Only administrators can change these." />
      {isLoading ? <Skeleton className="h-96 max-w-3xl" /> : error || !data ? <ErrorState error={error} onRetry={refetch} /> : <SettingsForm key={data.updatedAt} initial={toForm(data)} updatedAt={data.updatedAt} />}
    </div>
  );
}
