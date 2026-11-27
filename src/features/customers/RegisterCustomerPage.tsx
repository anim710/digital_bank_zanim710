"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch } from "@/store";
import { pushToast } from "@/features/ui/uiSlice";
import { useRegisterCustomerMutation } from "./customersApi";
import { useAreaBase } from "@/lib/hooks";
import { fieldErrors } from "@/lib/api-errors";
import type { AccountType } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page";

const EMPTY = { name: "", email: "", phone: "", address: "", nationalId: "", dateOfBirth: "", password: "", initialAccountType: "SAVINGS" as AccountType | "" };
type Form = typeof EMPTY;

function validate(f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = "Enter the customer's full name";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Enter a valid email";
  if (!/^\+?[0-9 ()-]{7,20}$/.test(f.phone)) e.phone = "Enter a valid phone number";
  if (f.address.trim().length < 5) e.address = "Enter a full address";
  if (!/^[A-Za-z0-9-]{5,30}$/.test(f.nationalId)) e.nationalId = "5-30 letters, digits or dashes";
  if (!f.dateOfBirth) e.dateOfBirth = "Enter the date of birth";
  if (f.password.length < 10 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = "At least 10 characters with a letter and a number";
  return e;
}

export function RegisterCustomerPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const base = useAreaBase();
  const [register, state] = useRegisterCustomerMutation();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const bind = (key: keyof Form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clientErrors = validate(form);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    const result = await register({ ...form, initialAccountType: form.initialAccountType || undefined });
    if ("data" in result && result.data) {
      dispatch(pushToast({ tone: "success", title: "Customer registered", body: result.data.account ? `Account ${result.data.account.accountNumber} opened.` : undefined }));
      router.push(`${base}/customers/${result.data.customer.id}`);
    } else if ("error" in result) {
      setErrors(fieldErrors(result.error));
    }
  };

  return (
    <div>
      <PageHeader back={{ href: `${base}/customers`, label: "Customers" }} title="Register a customer" description="Create the customer's online banking profile and, optionally, their first account." />
      <Card className="max-w-3xl">
        <CardHeader title="Customer information" description="Identity must be verified before money can leave the account." />
        <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
          <Field label="Full name" error={errors.name}>{(p) => <Input {...p} {...bind("name")} autoComplete="off" />}</Field>
          <Field label="Email" error={errors.email}>{(p) => <Input {...p} {...bind("email")} type="email" autoComplete="off" />}</Field>
          <Field label="Phone" error={errors.phone}>{(p) => <Input {...p} {...bind("phone")} type="tel" placeholder="+1 555 010 2030" />}</Field>
          <Field label="Date of birth" error={errors.dateOfBirth}>{(p) => <Input {...p} {...bind("dateOfBirth")} type="date" />}</Field>
          <Field label="Address" error={errors.address} className="sm:col-span-2">{(p) => <Input {...p} {...bind("address")} />}</Field>
          <Field label="National ID number" error={errors.nationalId}>{(p) => <Input {...p} {...bind("nationalId")} />}</Field>
          <Field label="Temporary password" error={errors.password} hint="Share securely; the customer should change it.">
            {(p) => <Input {...p} {...bind("password")} type="password" autoComplete="new-password" />}
          </Field>
          <Field label="Open an account now" className="sm:col-span-2">
            {(p) => (
              <Select {...p} {...bind("initialAccountType")}>
                <option value="">No account yet</option>
                <option value="SAVINGS">Savings account</option>
                <option value="CURRENT">Current account</option>
                <option value="BUSINESS">Business account</option>
              </Select>
            )}
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" loading={state.isLoading}>
              Register customer
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
