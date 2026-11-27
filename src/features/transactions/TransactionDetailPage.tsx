"use client";

import { useState } from "react";
import { Download, Flag, FlagOff, Undo2 } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useClearFlagMutation, useFlagTransactionMutation, useGetTransactionQuery, useReverseTransactionMutation } from "./transactionsApi";
import { counterparty } from "./TransactionTable";
import { useAreaBase, useRole } from "@/lib/hooks";
import { Card, CardHeader, DetailList } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { Alert, ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader, Amount } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, formatDateTime, humanize } from "@/lib/format";

type Action = "flag" | "reverse" | null;

export function TransactionDetailPage({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  const role = useRole();
  const base = useAreaBase();
  const { data: t, error, isLoading, refetch } = useGetTransactionQuery(id);
  const [flag, flagState] = useFlagTransactionMutation();
  const [clear, clearState] = useClearFlagMutation();
  const [reverse, reverseState] = useReverseTransactionMutation();
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !t) return <ErrorState error={error} onRetry={refetch} />;

  const backOffice = role !== "CUSTOMER";
  const canReverse = role === "ADMIN" && t.type === "TRANSFER" && t.status === "COMPLETED";

  const submit = async () => {
    const result = action === "flag" ? await flag({ id: t.id, reason }) : await reverse({ id: t.id, reason });
    if (!("error" in result)) {
      dispatch(pushToast({ tone: "success", title: action === "flag" ? "Transaction flagged for admin review" : "Transfer reversed" }));
      setAction(null);
      setReason("");
    }
  };

  const party = (p: typeof t.sender) => (p ? `${p.owner.name} · ${formatAccountNumber(p.accountNumber)}` : "Bank (cash / loan)");

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: `${base}/transactions`, label: "All transactions" }}
        title={humanize(t.type)}
        description={<span className="font-mono">{t.reference}</span>}
        actions={
          <>
            <a href={`/api/v1/transactions/${t.id}/receipt`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">
              <Download className="size-4" aria-hidden />
              PDF receipt
            </a>
            {backOffice && !t.flagged && (
              <Button variant="secondary" icon={<Flag className="size-4" />} onClick={() => setAction("flag")}>
                Flag for review
              </Button>
            )}
            {role === "ADMIN" && t.flagged && (
              <Button
                variant="secondary"
                icon={<FlagOff className="size-4" />}
                loading={clearState.isLoading}
                onClick={async () => {
                  if (!("error" in (await clear(t.id)))) dispatch(pushToast({ tone: "success", title: "Flag cleared" }));
                }}
              >
                Clear flag
              </Button>
            )}
            {canReverse && (
              <Button variant="danger" icon={<Undo2 className="size-4" />} onClick={() => setAction("reverse")}>
                Reverse
              </Button>
            )}
          </>
        }
      />

      {t.flagged && t.flagReason && (
        <Alert tone="error" title="Flagged for review">
          {t.flagReason}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-5 py-6">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Amount</p>
              <Amount cents={t.amount} direction={t.direction} className="text-3xl font-semibold" />
            </div>
            <StatusBadge status={t.status} />
          </div>
          <DetailList
            items={[
              ["Transaction ID", <span key="r" className="font-mono">{t.reference}</span>],
              ["Type", humanize(t.type)],
              ["From", party(t.sender)],
              ["To", party(t.receiver)],
              ...(backOffice ? [] : ([["Counterparty", counterparty(t)]] as [string, string][])),
              ["Fee", formatMoney(t.fee)],
              ["Description", t.description ?? "-"],
              ["Created", formatDateTime(t.createdAt)],
              ["Completed", t.completedAt ? formatDateTime(t.completedAt) : "-"],
              ...(t.reversedAt ? ([["Reversed", formatDateTime(t.reversedAt)]] as [string, string][]) : []),
              ...(t.loan ? ([["Loan", t.loan.reference]] as [string, string][]) : []),
              ...(t.request?.reviewNote ? ([["Reviewer note", t.request.reviewNote]] as [string, string][]) : []),
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Ledger entries" description={backOffice ? "Every balance change this transaction made" : "Balance changes on your accounts"} />
          {t.entries.length ? (
            <Table className="min-w-0">
              <thead>
                <tr>
                  <Th>Entry</Th>
                  <Th className="text-right">Balance after</Th>
                </tr>
              </thead>
              <tbody>
                {t.entries.map((e) => (
                  <Tr key={e.id}>
                    <Td>
                      <span className={e.direction === "CREDIT" ? "text-success" : "text-fg"}>
                        {e.direction === "CREDIT" ? "+" : "-"}
                        {formatMoney(e.amount)}
                      </span>
                      <p className="text-xs text-muted">{formatDateTime(e.createdAt)}</p>
                    </Td>
                    <Td className="text-right tabular-nums">{formatMoney(e.balanceAfter)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted">No balance changes yet (pending or rejected).</p>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={action !== null}
        onClose={() => setAction(null)}
        onConfirm={submit}
        loading={flagState.isLoading || reverseState.isLoading}
        confirmDisabled={reason.trim().length < 3}
        title={action === "flag" ? "Flag transaction for review" : "Reverse this transfer?"}
        description={
          action === "reverse"
            ? `${formatMoney(t.amount)} returns to the sender (plus the ${formatMoney(t.fee)} fee) and is taken back from the receiver. This cannot be undone.`
            : "Admins will be notified and the transaction will appear in the flagged queue."
        }
        confirmLabel={action === "flag" ? "Flag transaction" : "Reverse transfer"}
        tone={action === "reverse" ? "danger" : "primary"}
      >
        <Field label="Reason" hint="At least 3 characters. Stored with the transaction.">
          {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />}
        </Field>
      </ConfirmDialog>
    </div>
  );
}
