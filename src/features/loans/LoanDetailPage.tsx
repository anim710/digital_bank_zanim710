"use client";

import Link from "next/link";
import { useState } from "react";
import { Banknote, Check, Forward, X } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useAddLoanNoteMutation, useDecideLoanMutation, useDisburseLoanMutation, useForwardLoanMutation, useGetLoanQuery, useRepayLoanMutation } from "./loansApi";
import { useGetAccountsQuery } from "@/features/accounts/accountsApi";
import { useAreaBase, useRole } from "@/lib/hooks";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, formatDate, formatDateTime, formatRate, humanize } from "@/lib/format";
import { Card, CardHeader, DetailList, StatCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Table, Td, Th, Tr } from "@/components/ui/table";
import { Alert, ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

type Dialog = "forward" | "approve" | "reject" | "disburse" | "repay" | null;

export function LoanDetailPage({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  const role = useRole();
  const base = useAreaBase();
  const { data: loan, error, isLoading, refetch } = useGetLoanQuery(id);
  const { data: accounts } = useGetAccountsQuery({ pageSize: 50 }, { skip: role !== "CUSTOMER" });
  const [addNote, noteState] = useAddLoanNoteMutation();
  const [forward, forwardState] = useForwardLoanMutation();
  const [decide, decideState] = useDecideLoanMutation();
  const [disburse, disburseState] = useDisburseLoanMutation();
  const [repay, repayState] = useRepayLoanMutation();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [text, setText] = useState("");
  const [rate, setRate] = useState("");
  const [note, setNote] = useState("");
  const [payFrom, setPayFrom] = useState("");
  const [pin, setPin] = useState("");

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !loan) return <ErrorState error={error} onRetry={refetch} />;

  const backOffice = role !== "CUSTOMER";
  const decidable = loan.status === "PENDING" || loan.status === "UNDER_REVIEW";
  const progress = loan.totalPayable ? Math.round((loan.summary.totalPaid / loan.totalPayable) * 100) : 0;

  const close = () => {
    setDialog(null);
    setText("");
    setPin("");
  };
  const done = (title: string) => {
    dispatch(pushToast({ tone: "success", title }));
    close();
  };

  const confirm = async () => {
    if (dialog === "forward") {
      if (!("error" in (await forward({ id, note: text || undefined })))) done("Application forwarded to admin");
    } else if (dialog === "approve") {
      const bps = rate ? Math.round(Number(rate) * 100) : undefined;
      if (!("error" in (await decide({ id, body: { decision: "APPROVE", interestRateBps: bps } })))) done("Loan approved");
    } else if (dialog === "reject") {
      if (!("error" in (await decide({ id, body: { decision: "REJECT", reason: text } })))) done("Loan rejected");
    } else if (dialog === "disburse") {
      if (!("error" in (await disburse(id)))) done("Loan disbursed to the customer's account");
    } else if (dialog === "repay") {
      if (!("error" in (await repay({ id, accountId: payFrom || loan.accountId, pin })))) done("Repayment successful");
    }
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    if (!("error" in (await addNote({ id, body: note })))) {
      setNote("");
      dispatch(pushToast({ tone: "success", title: "Note added" }));
    }
  };

  const dialogCopy: Record<Exclude<Dialog, null>, { title: string; label: string; tone?: "danger" }> = {
    forward: { title: "Forward to admin for approval?", label: "Forward application" },
    approve: { title: "Approve this loan?", label: "Approve loan" },
    reject: { title: "Reject this application?", label: "Reject", tone: "danger" },
    disburse: { title: `Disburse ${formatMoney(loan.principal)}?`, label: "Disburse funds" },
    repay: { title: `Pay instalment of ${formatMoney(loan.summary.nextInstallment?.amount ?? 0)}?`, label: "Pay now" },
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: `${base}/loans`, label: "Loans" }}
        title={`${humanize(loan.type)} loan`}
        description={<span className="font-mono">{loan.reference}</span>}
        actions={
          <>
            {backOffice && loan.status === "PENDING" && (
              <Button variant="secondary" icon={<Forward className="size-4" />} onClick={() => setDialog("forward")}>
                Forward to admin
              </Button>
            )}
            {role === "ADMIN" && decidable && (
              <>
                <Button variant="secondary" icon={<X className="size-4" />} onClick={() => setDialog("reject")}>
                  Reject
                </Button>
                <Button icon={<Check className="size-4" />} onClick={() => setDialog("approve")}>
                  Approve
                </Button>
              </>
            )}
            {role === "ADMIN" && loan.status === "APPROVED" && (
              <Button icon={<Banknote className="size-4" />} onClick={() => setDialog("disburse")}>
                Disburse funds
              </Button>
            )}
            {role === "CUSTOMER" && loan.status === "ACTIVE" && loan.summary.nextInstallment && (
              <Button icon={<Banknote className="size-4" />} onClick={() => setDialog("repay")}>
                Pay next instalment
              </Button>
            )}
          </>
        }
      />

      {loan.status === "REJECTED" && loan.rejectionReason && <Alert tone="error" title="Application rejected">{loan.rejectionReason}</Alert>}
      {loan.status === "APPROVED" && <Alert tone="success" title="Approved">Funds will be credited to account {formatAccountNumber(loan.account.accountNumber)} once disbursed.</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Principal" value={formatMoney(loan.principal)} hint={`${loan.termMonths} months`} />
        <StatCard label="Interest rate" value={formatRate(loan.interestRateBps)} tone="info" hint={loan.interestRateBps === null ? "Set on approval" : "Annual"} />
        <StatCard label="Monthly payment" value={loan.monthlyPayment ? formatMoney(loan.monthlyPayment) : "-"} tone="warning" />
        <StatCard label="Remaining balance" value={formatMoney(loan.outstanding)} tone="success" hint={loan.totalPayable ? `${progress}% repaid` : undefined} />
      </div>

      {loan.totalPayable ? (
        <Card className="p-5">
          <div className="flex justify-between text-sm">
            <span className="text-muted">Repayment progress</span>
            <span className="font-medium tabular-nums">
              {formatMoney(loan.summary.totalPaid)} of {formatMoney(loan.totalPayable)}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${progress}%` }} />
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Application" action={<StatusBadge status={loan.status} />} />
          <DetailList
            items={[
              ...(backOffice
                ? ([["Borrower", <Link key="b" href={`${base}/customers/${loan.borrower.id}`} className="text-brand hover:underline">{loan.borrower.name}</Link>], ["KYC", <StatusBadge key="k" status={loan.borrower.kycStatus} />]] as [string, React.ReactNode][])
                : []),
              ["Monthly income", formatMoney(loan.monthlyIncome)],
              ["Employment", humanize(loan.employmentStatus)],
              ...(loan.summary.debtToIncomeBps !== null ? ([["Payment / income", `${(loan.summary.debtToIncomeBps / 100).toFixed(1)}%`]] as [string, string][]) : []),
              ["Paid into", formatAccountNumber(loan.account.accountNumber)],
              ["Purpose", loan.description ?? "-"],
              ["Applied", formatDateTime(loan.createdAt)],
              ...(loan.decidedAt ? ([["Decided", formatDateTime(loan.decidedAt)]] as [string, string][]) : []),
              ...(loan.disbursedAt ? ([["Disbursed", formatDateTime(loan.disbursedAt)]] as [string, string][]) : []),
            ]}
          />
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Repayment schedule" description={loan.installments.length ? `${loan.summary.paidInstallments} of ${loan.installments.length} paid` : "Created when the loan is disbursed"} />
          {loan.installments.length ? (
            <div className="max-h-[28rem] overflow-y-auto">
              <Table>
                <thead className="sticky top-0">
                  <tr>
                    <Th>#</Th>
                    <Th>Due date</Th>
                    <Th className="text-right">Principal</Th>
                    <Th className="text-right">Interest</Th>
                    <Th className="text-right">Payment</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {loan.installments.map((i) => (
                    <Tr key={i.id}>
                      <Td>{i.number}</Td>
                      <Td>{formatDate(i.dueDate)}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(i.principal)}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(i.interest)}</Td>
                      <Td className="text-right font-medium tabular-nums">{formatMoney(i.amount)}</Td>
                      <Td>
                        <StatusBadge status={i.status} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          ) : (
            <EmptyState title="No schedule yet" description="The schedule is generated when the approved loan is disbursed." />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Repayment history" />
          {loan.transactions.length ? (
            <ul className="divide-y divide-line">
              {loan.transactions.map((t) => (
                <li key={t.id}>
                  <Link href={`${base}/transactions/${t.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2/50">
                    <div>
                      <p className="text-sm font-medium">{humanize(t.type)}</p>
                      <p className="font-mono text-xs text-muted">{t.reference} · {formatDateTime(t.createdAt)}</p>
                    </div>
                    <span className={`font-medium tabular-nums ${t.type === "LOAN_DISBURSEMENT" ? "text-success" : ""}`}>{formatMoney(t.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No payments yet" />
          )}
        </Card>

        {backOffice && (
          <Card>
            <CardHeader title="Internal notes" description="Visible to bank staff and admins only" />
            <div className="space-y-3 p-5">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note about income checks, documents, risk..." maxLength={2000} aria-label="New note" />
              <div className="flex justify-end">
                <Button size="sm" onClick={saveNote} loading={noteState.isLoading} disabled={!note.trim()}>
                  Add note
                </Button>
              </div>
              <ul className="space-y-3">
                {loan.notes.map((n) => (
                  <li key={n.id} className="rounded-lg border border-line bg-surface-2/40 p-3">
                    <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                    <p className="mt-1 text-xs text-muted">
                      {n.authorName} · {formatDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        )}
      </div>

      {dialog && (
        <ConfirmDialog
          open
          onClose={close}
          onConfirm={confirm}
          loading={forwardState.isLoading || decideState.isLoading || disburseState.isLoading || repayState.isLoading}
          title={dialogCopy[dialog].title}
          confirmLabel={dialogCopy[dialog].label}
          tone={dialogCopy[dialog].tone ?? "primary"}
          confirmDisabled={(dialog === "reject" && text.trim().length < 3) || (dialog === "repay" && !/^\d{4,6}$/.test(pin))}
          description={
            dialog === "disburse"
              ? `Credits ${formatAccountNumber(loan.account.accountNumber)} and starts the ${loan.termMonths}-month schedule. Recorded as a banking transaction.`
              : dialog === "approve"
                ? "The rate is fixed at approval. Leave blank to use the standard rate for this loan type."
                : undefined
          }
        >
          {dialog === "forward" && <Field label="Note for the admin (optional)">{(p) => <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} />}</Field>}
          {dialog === "reject" && <Field label="Reason (shared with the customer)">{(p) => <Textarea {...p} value={text} onChange={(e) => setText(e.target.value)} />}</Field>}
          {dialog === "approve" && (
            <Field label="Annual interest rate (%)" hint="e.g. 9.5">
              {(p) => <Input {...p} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ""))} placeholder="Standard rate" />}
            </Field>
          )}
          {dialog === "repay" && (
            <div className="space-y-4">
              <Field label="Pay from">
                {(p) => (
                  <Select {...p} value={payFrom || loan.accountId} onChange={(e) => setPayFrom(e.target.value)}>
                    {accounts?.items
                      .filter((a) => a.status === "ACTIVE")
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {humanize(a.type)} {formatAccountNumber(a.accountNumber)} · {formatMoney(a.balance)}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
              <Field label="Transaction PIN">
                {(p) => <Input {...p} type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />}
              </Field>
            </div>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
