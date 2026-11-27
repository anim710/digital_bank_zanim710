"use client";

import Link from "next/link";
import { useState } from "react";
import { Ban, BadgeCheck, CirclePlay, CircleX, Plus, UserX } from "lucide-react";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useGetCustomerQuery, useSetCustomerStatusMutation, useVerifyCustomerMutation } from "./customersApi";
import { useOpenAccountMutation } from "@/features/accounts/accountsApi";
import { useGetTransactionsQuery } from "@/features/transactions/transactionsApi";
import { TransactionTable } from "@/features/transactions/TransactionTable";
import { AccountCard } from "@/features/accounts/AccountCard";
import { useAreaBase, useRole } from "@/lib/hooks";
import { formatMoney } from "@/lib/money";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import type { AccountType, UserStatus } from "@/lib/types";
import { Card, CardHeader, DetailList } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Pagination } from "@/components/ui/table";
import { Alert, ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

type Pending = { kind: "status"; status: UserStatus } | { kind: "verify"; decision: "VERIFIED" | "REJECTED" } | { kind: "account" } | null;

export function CustomerDetailPage({ id }: { id: string }) {
  const dispatch = useAppDispatch();
  const role = useRole();
  const base = useAreaBase();
  const [page, setPage] = useState(1);
  const { data: c, error, isLoading, refetch } = useGetCustomerQuery(id);
  const { data: txns } = useGetTransactionsQuery({ customerId: id, page, pageSize: 10 });
  const [setStatus, statusState] = useSetCustomerStatusMutation();
  const [verify, verifyState] = useVerifyCustomerMutation();
  const [openAccount, openState] = useOpenAccountMutation();
  const [pending, setPending] = useState<Pending>(null);
  const [accountType, setAccountType] = useState<AccountType>("SAVINGS");
  const [nickname, setNickname] = useState("");

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !c) return <ErrorState error={error} onRetry={refetch} />;

  const confirm = async () => {
    if (!pending) return;
    let ok = false;
    if (pending.kind === "status") ok = !("error" in (await setStatus({ id, status: pending.status })));
    if (pending.kind === "verify") ok = !("error" in (await verify({ id, decision: pending.decision })));
    if (pending.kind === "account") ok = !("error" in (await openAccount({ ownerId: id, type: accountType, nickname: nickname || undefined })));
    if (ok) {
      dispatch(pushToast({ tone: "success", title: "Customer updated" }));
      setPending(null);
      setNickname("");
    }
  };

  const copy = (): { title: string; label: string; tone?: "danger"; description?: string } => {
    if (!pending) return { title: "", label: "" };
    if (pending.kind === "account") return { title: "Open a new account", label: "Open account" };
    if (pending.kind === "verify")
      return pending.decision === "VERIFIED"
        ? { title: "Mark identity as verified?", label: "Verify customer", description: "Confirms ID documents were checked. Unlocks withdrawals and transfers." }
        : { title: "Reject identity verification?", label: "Reject", tone: "danger", description: "Money will not be able to leave this customer's accounts." };
    const map = {
      ACTIVE: { title: "Activate this customer?", label: "Activate", description: "The customer can sign in and transact again." },
      INACTIVE: { title: "Deactivate this customer?", label: "Deactivate", tone: "danger" as const, description: "The customer is signed out of every session and cannot log in." },
      BLOCKED: { title: "Block this customer?", label: "Block customer", tone: "danger" as const, description: "Use for suspected fraud. The customer is locked out immediately." },
    };
    return map[pending.status];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: `${base}/customers`, label: "Customers" }}
        title={c.name}
        description={c.email}
        actions={
          <>
            {c.kycStatus !== "VERIFIED" && (
              <Button variant="secondary" icon={<BadgeCheck className="size-4" />} onClick={() => setPending({ kind: "verify", decision: "VERIFIED" })}>
                Verify identity
              </Button>
            )}
            {c.kycStatus === "PENDING" && (
              <Button variant="ghost" icon={<CircleX className="size-4" />} onClick={() => setPending({ kind: "verify", decision: "REJECTED" })}>
                Reject ID
              </Button>
            )}
            <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setPending({ kind: "account" })} disabled={c.status !== "ACTIVE"}>
              Open account
            </Button>
            {role === "ADMIN" &&
              (c.status === "ACTIVE" ? (
                <>
                  <Button variant="secondary" icon={<UserX className="size-4" />} onClick={() => setPending({ kind: "status", status: "INACTIVE" })}>
                    Deactivate
                  </Button>
                  <Button variant="danger" icon={<Ban className="size-4" />} onClick={() => setPending({ kind: "status", status: "BLOCKED" })}>
                    Block
                  </Button>
                </>
              ) : (
                <Button icon={<CirclePlay className="size-4" />} onClick={() => setPending({ kind: "status", status: "ACTIVE" })}>
                  Activate
                </Button>
              ))}
          </>
        }
      />

      {c.status !== "ACTIVE" && <Alert tone="error" title={`Profile ${c.status.toLowerCase()}`}>This customer cannot sign in or move money.</Alert>}
      {c.kycStatus === "PENDING" && <Alert tone="warning" title="Identity not yet verified">Deposits are allowed, but withdrawals and transfers stay blocked until verification.</Alert>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Customer details" />
          <DetailList
            items={[
              ["Status", <StatusBadge key="s" status={c.status} />],
              ["Verification", <StatusBadge key="k" status={c.kycStatus} />],
              ["Phone", c.phone ?? "-"],
              ["Address", c.address ?? "-"],
              ["National ID", c.nationalId ?? "-"],
              ["Date of birth", c.dateOfBirth ? formatDate(c.dateOfBirth) : "-"],
              ["Customer since", formatDate(c.createdAt)],
              ["Registered by", c.createdBy?.name ?? "Self / seed"],
              ["Verified by", c.verifiedBy ? `${c.verifiedBy.name}${c.verifiedAt ? ` on ${formatDateTime(c.verifiedAt)}` : ""}` : "-"],
            ]}
          />
        </Card>
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Accounts" description={`${c.accounts.length} account(s) · ${formatMoney(c.accounts.reduce((s, a) => s + a.balance, 0))} total`} />
            {c.accounts.length ? (
              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                {c.accounts.map((a) => (
                  <AccountCard key={a.id} account={a} href={role === "ADMIN" ? `/admin/accounts?q=${a.accountNumber}` : undefined} />
                ))}
              </div>
            ) : (
              <EmptyState title="No accounts yet" description="Open the customer's first account to get started." />
            )}
          </Card>
          <Card>
            <CardHeader title="Loans" />
            {c.loans.length ? (
              <ul className="divide-y divide-line">
                {c.loans.map((l) => (
                  <li key={l.id}>
                    <Link href={`${base}/loans/${l.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2/50">
                      <span className="text-sm">
                        <span className="font-mono text-xs text-muted">{l.reference}</span> · {humanize(l.type)} · {formatMoney(l.principal)}
                      </span>
                      <StatusBadge status={l.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No loan applications.</p>
            )}
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title="Transaction history" />
        {txns && txns.items.length ? (
          <>
            <TransactionTable items={txns.items} backOffice />
            <Pagination page={txns.page} totalPages={txns.totalPages} total={txns.total} onPage={setPage} />
          </>
        ) : (
          <EmptyState title="No transactions yet" />
        )}
      </Card>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={confirm}
        loading={statusState.isLoading || verifyState.isLoading || openState.isLoading}
        title={copy().title}
        description={copy().description}
        confirmLabel={copy().label}
        tone={copy().tone ?? "primary"}
      >
        {pending?.kind === "account" && (
          <div className="space-y-4">
            <Field label="Account type">
              {(p) => (
                <Select {...p} value={accountType} onChange={(e) => setAccountType(e.target.value as AccountType)}>
                  <option value="SAVINGS">Savings</option>
                  <option value="CURRENT">Current</option>
                  <option value="BUSINESS">Business</option>
                </Select>
              )}
            </Field>
            <Field label="Nickname (optional)">{(p) => <Input {...p} value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={40} />}</Field>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
