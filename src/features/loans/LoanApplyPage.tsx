"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useApplyForLoanMutation } from "./loansApi";
import { useGetAccountsQuery } from "@/features/accounts/accountsApi";
import { fieldErrors } from "@/lib/api-errors";
import { formatMoney, isValidMoneyInput, parseMoney } from "@/lib/money";
import { formatAccountNumber, humanize } from "@/lib/format";
import { EmploymentStatus, LoanType } from "@/generated/prisma/browser";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page";

// Indicative rates shown before approval; the admin sets the final rate.
const INDICATIVE_BPS: Record<string, number> = { PERSONAL: 1199, HOME: 675, AUTO: 849, EDUCATION: 550, BUSINESS: 999 };
const TERMS = [6, 12, 24, 36, 48, 60, 120, 240, 360];

function estimateMonthly(principalCents: number, bps: number, months: number) {
  const r = bps / 10_000 / 12;
  return r === 0 ? principalCents / months : (principalCents * r) / (1 - Math.pow(1 + r, -months));
}

export function LoanApplyPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { data: accounts } = useGetAccountsQuery({ pageSize: 50 });
  const [apply, applyState] = useApplyForLoanMutation();
  const [form, setForm] = useState({
    accountId: "",
    type: "PERSONAL" as LoanType,
    amount: "",
    termMonths: 12,
    monthlyIncome: "",
    employmentStatus: "EMPLOYED" as EmploymentStatus,
    description: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const amountCents = isValidMoneyInput(form.amount) ? Number(parseMoney(form.amount)) : 0;
  const monthly = amountCents > 0 ? estimateMonthly(amountCents, INDICATIVE_BPS[form.type], form.termMonths) : 0;

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.accountId) next.accountId = "Choose the account to receive the funds";
    if (amountCents < 50_000 || amountCents > 100_000_000) next.amount = "Enter an amount between $500 and $1,000,000";
    if (!isValidMoneyInput(form.monthlyIncome)) next.monthlyIncome = "Enter your monthly income";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    const result = await apply({ ...form, description: form.description || undefined });
    setConfirming(false);
    if ("data" in result && result.data) {
      dispatch(pushToast({ tone: "success", title: "Application submitted", body: `Reference ${result.data.reference}` }));
      router.push(`/customer/loans/${result.data.id}`);
    } else if ("error" in result) {
      setErrors(fieldErrors(result.error));
    }
  };

  return (
    <div>
      <PageHeader back={{ href: "/customer/loans", label: "Loans" }} title="Apply for a loan" description="Tell us what you need. A loan officer reviews every application." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Application" />
          <form
            noValidate
            className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (validate()) setConfirming(true);
            }}
          >
            <Field label="Loan type" error={errors.type}>
              {(p) => (
                <Select {...p} value={form.type} onChange={(e) => set("type", e.target.value as LoanType)}>
                  {Object.values(LoanType).map((t) => (
                    <option key={t} value={t}>
                      {humanize(t)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Requested amount" error={errors.amount} hint="$500 to $1,000,000">
              {(p) => <MoneyInput {...p} value={form.amount} onChange={(v) => set("amount", v)} />}
            </Field>
            <Field label="Loan duration" error={errors.termMonths}>
              {(p) => (
                <Select {...p} value={form.termMonths} onChange={(e) => set("termMonths", Number(e.target.value))}>
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t} months{t >= 12 ? ` (${t / 12} yr)` : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Pay funds into" error={errors.accountId}>
              {(p) => (
                <Select {...p} value={form.accountId} onChange={(e) => set("accountId", e.target.value)}>
                  <option value="">Select an account</option>
                  {accounts?.items
                    .filter((a) => a.status === "ACTIVE")
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {humanize(a.type)} {formatAccountNumber(a.accountNumber)}
                      </option>
                    ))}
                </Select>
              )}
            </Field>
            <Field label="Monthly income" error={errors.monthlyIncome}>
              {(p) => <MoneyInput {...p} value={form.monthlyIncome} onChange={(v) => set("monthlyIncome", v)} />}
            </Field>
            <Field label="Employment status" error={errors.employmentStatus}>
              {(p) => (
                <Select {...p} value={form.employmentStatus} onChange={(e) => set("employmentStatus", e.target.value as EmploymentStatus)}>
                  {Object.values(EmploymentStatus).map((s) => (
                    <option key={s} value={s}>
                      {humanize(s)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Purpose of the loan" error={errors.description} className="sm:col-span-2">
              {(p) => <Textarea {...p} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={1000} placeholder="Briefly describe what the loan is for." />}
            </Field>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit">Review application</Button>
            </div>
          </form>
        </Card>
        <Card className="h-fit p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Estimated repayment</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{formatMoney(Math.round(monthly))}</p>
          <p className="text-sm text-muted">per month for {form.termMonths} months</p>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Indicative APR</dt>
              <dd className="font-medium">{(INDICATIVE_BPS[form.type] / 100).toFixed(2)}%</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Total repayable</dt>
              <dd className="font-medium tabular-nums">{formatMoney(Math.round(monthly * form.termMonths))}</dd>
            </div>
          </dl>
          <p className="mt-5 text-xs text-muted">Estimate only. Your final rate is confirmed when the application is approved.</p>
        </Card>
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={submit}
        loading={applyState.isLoading}
        title="Submit loan application?"
        description={`${humanize(form.type)} loan of ${formatMoney(amountCents)} over ${form.termMonths} months.`}
        confirmLabel="Submit application"
      />
    </div>
  );
}
