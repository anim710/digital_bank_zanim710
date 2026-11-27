"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useGetRequestsQuery, useReviewRequestMutation } from "./requestsApi";
import { formatMoney } from "@/lib/money";
import { formatAccountNumber, formatDateTime, humanize } from "@/lib/format";
import type { BankRequest, RequestStatus, RequestType } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Pagination, Table, Td, Th, Tr } from "@/components/ui/table";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

type Pending = { request: BankRequest; decision: "APPROVE" | "REJECT" } | null;

export function ReviewRequestsPage() {
  const dispatch = useAppDispatch();
  const [status, setStatus] = useState<RequestStatus | "">("PENDING");
  const [type, setType] = useState<RequestType | "">("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Pending>(null);
  const [note, setNote] = useState("");
  const { data, error, isLoading, refetch } = useGetRequestsQuery({ status, type, page });
  const [review, reviewState] = useReviewRequestMutation();

  const submit = async () => {
    if (!pending) return;
    const result = await review({ id: pending.request.id, decision: pending.decision, note: note || undefined });
    if ("data" in result) {
      dispatch(pushToast({ tone: "success", title: pending.decision === "APPROVE" ? "Request approved" : "Request rejected" }));
      setPending(null);
      setNote("");
    }
  };

  return (
    <div>
      <PageHeader title="Cash requests" description="Approve or reject customer deposit and withdrawal requests. Approval moves money immediately." />
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-line p-4">
          <Select value={status} onChange={(e) => { setStatus(e.target.value as RequestStatus | ""); setPage(1); }} className="w-44" aria-label="Status">
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </Select>
          <Select value={type} onChange={(e) => { setType(e.target.value as RequestType | ""); setPage(1); }} className="w-44" aria-label="Type">
            <option value="">All types</option>
            <option value="DEPOSIT">Deposits</option>
            <option value="WITHDRAWAL">Withdrawals</option>
          </Select>
        </div>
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
                  <Th>Customer</Th>
                  <Th>Type</Th>
                  <Th>Description</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <Tr key={r.id}>
                    <Td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</Td>
                    <Td>
                      <p className="font-medium">{r.account.owner.name}</p>
                      <p className="font-mono text-xs text-muted">{formatAccountNumber(r.account.accountNumber)}</p>
                    </Td>
                    <Td>{humanize(r.type)}</Td>
                    <Td className="max-w-56 truncate text-muted">{r.description ?? "-"}</Td>
                    <Td className="text-right font-medium tabular-nums">{formatMoney(r.amount)}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td className="text-right">
                      {r.status === "PENDING" ? (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => setPending({ request: r, decision: "REJECT" })}>
                            Reject
                          </Button>
                          <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => setPending({ request: r, decision: "APPROVE" })}>
                            Approve
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">{r.reviewedAt ? formatDateTime(r.reviewedAt) : ""}</span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="Nothing to review" description="New customer requests will appear here." />
        )}
      </Card>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={submit}
        loading={reviewState.isLoading}
        tone={pending?.decision === "REJECT" ? "danger" : "primary"}
        title={pending?.decision === "APPROVE" ? "Approve request?" : "Reject request?"}
        description={
          pending &&
          `${humanize(pending.request.type)} of ${formatMoney(pending.request.amount)} for ${pending.request.account.owner.name}. ${
            pending.decision === "APPROVE" ? "The account balance will change immediately." : "No money will move."
          }`
        }
        confirmLabel={pending?.decision === "APPROVE" ? "Approve" : "Reject"}
      >
        <Field label="Note to customer (optional)">{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}</Field>
      </ConfirmDialog>
    </div>
  );
}
