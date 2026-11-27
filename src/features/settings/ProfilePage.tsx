"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useGetProfileQuery, useSetPinMutation } from "./settingsApi";
import { fieldErrors } from "@/lib/api-errors";
import { formatDate } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/roles";
import { Card, CardHeader, DetailList } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Alert, ErrorState, Skeleton } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/badge";

export function ProfilePage() {
  const dispatch = useAppDispatch();
  const { theme, setTheme } = useTheme();
  const { data: profile, error, isLoading, refetch } = useGetProfileQuery();
  const [savePin, pinState] = useSetPinMutation();
  const [form, setForm] = useState({ password: "", pin: "", confirmPin: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !profile) return <ErrorState error={error} onRetry={refetch} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.password) next.password = "Enter your account password";
    if (!/^\d{4,6}$/.test(form.pin)) next.pin = "PIN must be 4 to 6 digits";
    if (form.pin !== form.confirmPin) next.confirmPin = "PINs do not match";
    setErrors(next);
    if (Object.keys(next).length) return;
    const result = await savePin(form);
    if ("error" in result) setErrors(fieldErrors(result.error));
    else {
      dispatch(pushToast({ tone: "success", title: profile.hasPin ? "PIN changed" : "PIN created" }));
      setForm({ password: "", pin: "", confirmPin: "" });
    }
  };

  const digits = (key: "pin" | "confirmPin") => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value.replace(/\D/g, "") }));

  return (
    <div>
      <PageHeader title="Profile & security" description="Your details, transaction PIN and display preferences." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your details" />
          <DetailList
            items={[
              ["Name", profile.name],
              ["Email", profile.email],
              ["Role", ROLE_LABEL[profile.role]],
              ["Phone", profile.phone ?? "-"],
              ...(profile.role === "CUSTOMER" ? ([["Identity", <StatusBadge key="k" status={profile.kycStatus} />]] as [string, React.ReactNode][]) : []),
              ["Member since", formatDate(profile.createdAt)],
            ]}
          />
        </Card>
        <div className="space-y-6">
          {profile.role === "CUSTOMER" && (
            <Card>
              <CardHeader title={profile.hasPin ? "Change transaction PIN" : "Create transaction PIN"} description="Required to authorise transfers and loan repayments." />
              <form onSubmit={submit} noValidate className="space-y-4 p-5">
                {!profile.hasPin && <Alert tone="warning">You need a PIN before you can send money.</Alert>}
                <Field label="Account password" error={errors.password}>
                  {(p) => <Input {...p} type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />}
                </Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="New PIN" error={errors.pin}>
                    {(p) => <Input {...p} type="password" inputMode="numeric" maxLength={6} value={form.pin} onChange={digits("pin")} />}
                  </Field>
                  <Field label="Confirm PIN" error={errors.confirmPin}>
                    {(p) => <Input {...p} type="password" inputMode="numeric" maxLength={6} value={form.confirmPin} onChange={digits("confirmPin")} />}
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={pinState.isLoading} icon={<KeyRound className="size-4" />}>
                    Save PIN
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <Card>
            <CardHeader title="Appearance" />
            <div className="p-5">
              <Field label="Theme">
                {(p) => (
                  <Select {...p} value={theme ?? "system"} onChange={(e) => setTheme(e.target.value)} className="max-w-xs">
                    <option value="system">Match system</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </Select>
                )}
              </Field>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
