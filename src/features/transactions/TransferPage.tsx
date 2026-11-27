"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeftRight, CircleCheck, Download, KeyRound, ShieldCheck } from "lucide-react";
import { useGetAccountsQuery, useLazyLookupRecipientQuery } from "@/features/accounts/accountsApi";
import { useGetProfileQuery, useGetSettingsQuery } from "@/features/settings/settingsApi";
import { useRequestOtpMutation, useTransferMutation } from "./transactionsApi";
import { newIdempotencyKey } from "@/store/api";
import { errorMessage, fieldErrors } from "@/lib/api-errors";
import { formatMoney, isValidMoneyInput, parseMoney } from "@/lib/money";
import { formatAccountNumber, humanize } from "@/lib/format";
import type { RecipientLookup, Transaction } from "@/lib/types";
import { Card, CardHeader, DetailList } from "@/components/ui/card";
import { Button, LinkButton } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Alert, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { cn } from "@/components/ui/cn";

type Mode = "other" | "own";
type Errors = Partial<Record<"fromAccountId" | "toAccountNumber" | "amount" | "pin" | "otp", string>>;

export function TransferPage() {
  const { data: accounts, isLoading } = useGetAccountsQuery({ pageSize: 50 });
  const { data: settings } = useGetSettingsQuery();
  const { data: profile } = useGetProfileQuery();
  const [lookup, lookupState] = useLazyLookupRecipientQuery();
  const [transfer, transferState] = useTransferMutation();
  const [requestOtp, otpState] = useRequestOtpMutation();

  const [mode, setMode] = useState<Mode>("other");
  const [fromAccountId, setFrom] = useState("");
  const [toOwnId, setToOwn] = useState("");
  const [toAccountNumber, setToNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [pin, setPin] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [recipient, setRecipient] = useState<RecipientLookup | null>(null);
  // One key per transfer attempt: double-clicks and network retries can never send money twice.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [done, setDone] = useState<Transaction | null>(null);

  const active = useMemo(() => accounts?.items.filter((a) => a.status === "ACTIVE") ?? [], [accounts]);
  const from = active.find((a) => a.id === fromAccountId);
  const targetNumber = mode === "own" ? active.find((a) => a.id === toOwnId)?.accountNumber ?? "" : toAccountNumber.replace(/\s/g, "");
  const cents = isValidMoneyInput(amount) ? Number(parseMoney(amount)) : 0;
  const fee = mode === "own" ? 0 : settings?.transferFee ?? 0;
  const needsOtp = settings ? cents >= settings.otpThreshold : false;

  const validate = (): boolean => {
    const next: Errors = {};
    if (!from) next.fromAccountId = "Choose the account to pay from";
    if (!/^\d{10}$/.test(targetNumber)) next.toAccountNumber = mode === "own" ? "Choose an account" : "Enter the 10-digit account number";
    if (targetNumber && from && targetNumber === from.accountNumber) next.toAccountNumber = "Choose a different account";
    if (!isValidMoneyInput(amount) || cents <= 0) next.amount = "Enter an amount like 125.50";
    else if (from && cents + fee > from.balance) next.amount = `Exceeds your available balance of ${formatMoney(from.balance)}`;
    else if (settings && cents > (from?.singleTxnLimit ?? settings.maxSingleTransaction)) {
      next.amount = `Single transfer limit is ${formatMoney(from?.singleTxnLimit ?? settings.maxSingleTransaction)}`;
    }
    if (!/^\d{4,6}$/.test(pin)) next.pin = "Enter your 4-6 digit transaction PIN";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const review = async () => {
    if (!validate()) return;
    const result = await lookup(targetNumber);
    if (result.error || !result.data) {
      setErrors({ toAccountNumber: errorMessage(result.error, "Recipient account not found") });
      return;
    }
    if (!result.data.canReceive) {
      setErrors({ toAccountNumber: "This account cannot receive transfers right now" });
      return;
    }
    setRecipient(result.data);
  };

  const sendCode = async () => {
    const result = await requestOtp();
    if ("data" in result && result.data) setChallengeId(result.data.challengeId);
  };

  const confirm = async () => {
    if (needsOtp && (!challengeId || !/^\d{6}$/.test(otpCode))) {
      setErrors({ otp: "Enter the 6-digit code from your notifications" });
      return;
    }
    const result = await transfer({
      idempotencyKey,
      body: {
        fromAccountId,
        toAccountNumber: targetNumber,
        amount,
        description: description || undefined,
        pin,
        otp: needsOtp && challengeId ? { challengeId, code: otpCode } : undefined,
      },
    });
    if ("data" in result && result.data) {
      setDone(result.data);
      setRecipient(null);
      setIdempotencyKey(newIdempotencyKey());
    } else if ("error" in result) {
      const fields = fieldErrors(result.error);
      if (Object.keys(fields).length) setErrors(fields);
    }
  };

  const reset = () => {
    setDone(null);
    setAmount("");
    setDescription("");
    setPin("");
    setOtpCode("");
    setChallengeId(null);
    setToNumber("");
    setErrors({});
  };

  if (isLoading) return <Skeleton className="h-96" />;

  if (done) {
    return (
      <div className="mx-auto max-w-lg">
        <Card className="p-8 text-center">
          <CircleCheck className="mx-auto size-12 text-success" aria-hidden />
          <h1 className="mt-4 text-xl font-semibold">Transfer complete</h1>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{formatMoney(done.amount)}</p>
          <p className="mt-2 text-sm text-muted">
            Transaction ID <span className="font-mono font-medium text-fg">{done.reference}</span>
          </p>
          {done.fee > 0 && <p className="text-sm text-muted">Fee charged: {formatMoney(done.fee)}</p>}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <a href={`/api/v1/transactions/${done.id}/receipt`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface-2">
              <Download className="size-4" aria-hidden /> Receipt
            </a>
            <LinkButton href={`/customer/transactions/${done.id}`} variant="secondary">
              View details
            </LinkButton>
            <Button onClick={reset}>New transfer</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Transfer money" description="Send money between your own accounts or to another Corvane customer." />
      {profile && !profile.hasPin && (
        <div className="mb-6">
          <Alert tone="warning" title="Set a transaction PIN first">
            Transfers require a PIN. <Link href="/profile" className="font-medium underline">Create one in Profile &amp; security</Link>.
          </Alert>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Transfer details" />
          <form
            className="space-y-5 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void review();
            }}
            noValidate
          >
            <div className="inline-flex rounded-lg border border-line bg-surface-2 p-1" role="tablist">
              {(["other", "own"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cn("rounded-md px-3 py-1.5 text-sm font-medium", mode === m ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}
                >
                  {m === "other" ? "To another customer" : "Between my accounts"}
                </button>
              ))}
            </div>

            <Field label="From account" error={errors.fromAccountId}>
              {(p) => (
                <Select {...p} value={fromAccountId} onChange={(e) => setFrom(e.target.value)}>
                  <option value="">Select an account</option>
                  {active.map((a) => (
                    <option key={a.id} value={a.id}>
                      {humanize(a.type)} {formatAccountNumber(a.accountNumber)} · {formatMoney(a.balance)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            {mode === "own" ? (
              <Field label="To account" error={errors.toAccountNumber}>
                {(p) => (
                  <Select {...p} value={toOwnId} onChange={(e) => setToOwn(e.target.value)}>
                    <option value="">Select an account</option>
                    {active
                      .filter((a) => a.id !== fromAccountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {humanize(a.type)} {formatAccountNumber(a.accountNumber)}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
            ) : (
              <Field label="Recipient account number" error={errors.toAccountNumber} hint="10 digits, e.g. 40 1234 5678">
                {(p) => <Input {...p} inputMode="numeric" autoComplete="off" value={toAccountNumber} onChange={(e) => setToNumber(e.target.value.replace(/[^\d\s]/g, ""))} placeholder="40 0000 0000" maxLength={13} />}
              </Field>
            )}

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="Amount" error={errors.amount} hint={fee > 0 ? `Transfer fee ${formatMoney(fee)}` : "No fee"}>
                {(p) => <MoneyInput {...p} value={amount} onChange={setAmount} />}
              </Field>
              <Field label="Transaction PIN" error={errors.pin}>
                {(p) => <Input {...p} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" />}
              </Field>
            </div>

            <Field label="Description (optional)">
              {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={140} placeholder="e.g. Rent for March" />}
            </Field>

            {needsOtp && (
              <Alert tone="info" title="Extra verification required">
                Transfers of {formatMoney(settings!.otpThreshold)} or more need a one-time code. You&apos;ll be asked for it on the next step.
              </Alert>
            )}

            <div className="flex justify-end">
              <Button type="submit" loading={lookupState.isFetching} icon={<ArrowLeftRight className="size-4" />}>
                Review transfer
              </Button>
            </div>
          </form>
        </Card>

        <Card className="h-fit">
          <CardHeader title="Your limits" description="Set by the bank" />
          {settings ? (
            <DetailList
              items={[
                ["Single transfer", formatMoney(from?.singleTxnLimit ?? settings.maxSingleTransaction)],
                ["Daily transfers", formatMoney(from?.dailyLimit ?? settings.dailyTransferLimit)],
                ["Minimum balance", formatMoney(settings.minimumBalance)],
                ["Fee (other customers)", formatMoney(settings.transferFee)],
                ["2FA above", formatMoney(settings.otpThreshold)],
              ]}
            />
          ) : (
            <Skeleton className="m-5 h-40" />
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={recipient !== null}
        onClose={() => setRecipient(null)}
        onConfirm={confirm}
        loading={transferState.isLoading}
        title="Confirm transfer"
        description="Check the details. Money moves immediately once confirmed."
        confirmLabel={`Send ${formatMoney(cents)}`}
      >
        {recipient && (
          <div className="space-y-4">
            <dl className="divide-y divide-line rounded-lg border border-line text-sm">
              {[
                ["Recipient", `${recipient.holderName}${recipient.ownAccount ? " (you)" : ""}`],
                ["Account", formatAccountNumber(recipient.accountNumber)],
                ["Amount", formatMoney(cents)],
                ["Fee", formatMoney(fee)],
                ["Total debited", formatMoney(cents + fee)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-medium tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {needsOtp && (
              <div className="space-y-2 rounded-lg border border-line bg-surface-2/50 p-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <ShieldCheck className="size-4 text-brand" aria-hidden /> Two-factor verification
                </p>
                {challengeId ? (
                  <Field label="6-digit code" error={errors.otp} hint="Sent to your notification centre (bell icon, top right).">
                    {(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))} />}
                  </Field>
                ) : (
                  <Button type="button" variant="secondary" size="sm" loading={otpState.isLoading} onClick={sendCode} icon={<KeyRound className="size-4" />}>
                    Send verification code
                  </Button>
                )}
              </div>
            )}
            {transferState.error ? <Alert tone="error">{errorMessage(transferState.error)}</Alert> : null}
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
