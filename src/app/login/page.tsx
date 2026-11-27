import type { Metadata } from "next";
import { Suspense } from "react";
import { Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/features/auth/LoginForm";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

export const metadata: Metadata = { title: "Sign in" };

const POINTS = [
  { icon: LockKeyhole, title: "Atomic, ledgered transfers", body: "Every movement is double-entry and all-or-nothing." },
  { icon: Fingerprint, title: "PIN + one-time codes", body: "Large transfers need step-up verification." },
  { icon: ShieldCheck, title: "Real-time fraud rules", body: "Unusual activity is flagged for review instantly." },
];

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-32 -top-32 size-[28rem] rounded-full bg-brand/25 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-40 -left-20 size-[26rem] rounded-full bg-accent/15 blur-3xl" aria-hidden />
        <Logo />
        <div className="relative mt-auto max-w-md">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">Online banking</p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">Banking that keeps every cent accounted for.</h2>
          <ul className="mt-10 space-y-5">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
                  <Icon className="size-5 text-accent" aria-hidden />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-sidebar-fg">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-sidebar-fg/70">Simulated bank for assessment purposes. No real money or cards are used.</p>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <span className="lg:invisible">
            <Logo />
          </span>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
