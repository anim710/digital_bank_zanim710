"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { login } from "./authSlice";
import { homeFor } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

// Fictitious seed users so evaluators can try every role (see README "Demo credentials").
const DEMO = [
  { role: "Admin", email: "admin@corvane.test", password: "Admin@12345" },
  { role: "Staff", email: "staff@corvane.test", password: "Staff@12345" },
  { role: "Customer", email: "alice@corvane.test", password: "Customer@123" },
];

/** Only same-site relative paths are honoured as post-login destinations (prevents open redirects). */
function safeCallback(url: string | null): string | null {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

export function LoginForm() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const params = useSearchParams();
  const { status, error } = useAppSelector((s) => s.auth);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await dispatch(login({ email: email.trim(), password }));
    if (login.fulfilled.match(result)) {
      const callback = safeCallback(params.get("callbackUrl"));
      const home = homeFor(result.payload.role);
      router.replace(callback?.startsWith(home) ? callback : home);
      router.refresh();
    }
  };

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted">Access online banking with your Corvane credentials.</p>

      <div className="mt-6 space-y-3">
        {params.get("expired") && <Alert tone="warning">Your session ended. Please sign in again.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">
          {(p) => (
            <div className="relative">
              <Input {...p} type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-2 grid place-items-center px-1 text-muted hover:text-fg" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        <Button type="submit" className="w-full" loading={status === "authenticating"} icon={<LogIn className="size-4" />}>
          Sign in
        </Button>
      </form>

      <div className="mt-8 rounded-xl border border-dashed border-line p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Demo access</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {DEMO.map((d) => (
            <button
              key={d.role}
              type="button"
              onClick={() => {
                setEmail(d.email);
                setPassword(d.password);
              }}
              className="rounded-lg border border-line bg-surface px-2 py-2 text-xs font-medium hover:border-brand hover:text-brand"
            >
              {d.role}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Fills the form with a seeded demo user. Customer transaction PIN: 1234.</p>
      </div>
    </div>
  );
}
