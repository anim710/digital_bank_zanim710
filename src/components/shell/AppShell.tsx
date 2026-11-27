"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { closeSidebar, toggleSidebar } from "@/features/ui/uiSlice";
import { logout } from "@/features/auth/authSlice";
import { baseApi } from "@/store/api";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/roles";
import { cn } from "../ui/cn";
import { Logo } from "./Logo";
import { NAV } from "./nav";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function GlobalProgress() {
  const busy = useAppSelector((s) => s.ui.inflight > 0);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden" aria-hidden>
      {busy && <div className="h-full w-1/3 bg-brand" style={{ animation: "progress 1s ease-in-out infinite" }} />}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pathname = usePathname();
  const user = useAppSelector((s) => s.auth.user);
  const status = useAppSelector((s) => s.auth.status);
  const sidebarOpen = useAppSelector((s) => s.ui.sidebarOpen);

  // A 401 from any API call (expired or revoked session) drops cached data and sends the user back to sign in.
  useEffect(() => {
    if (status !== "expired") return;
    dispatch(baseApi.util.resetApiState());
    router.replace("/login?expired=1");
  }, [status, dispatch, router]);

  useEffect(() => {
    dispatch(closeSidebar());
  }, [pathname, dispatch]);

  if (!user) return null;
  const home = ROLE_HOME[user.role];
  const isActive = (href: string) => (href === home ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const signOut = async () => {
    await dispatch(logout());
    // Never let one user's cached banking data survive into the next session in this tab.
    dispatch(baseApi.util.resetApiState());
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen lg:pl-64">
      {sidebarOpen && <button className="fixed inset-0 z-30 bg-black/50 lg:hidden" aria-label="Close menu" onClick={() => dispatch(closeSidebar())} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar text-sidebar-fg transition-transform lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Main navigation"
      >
        <div className="flex h-16 items-center justify-between px-5 text-white">
          <Link href={home}>
            <Logo />
          </Link>
          <button className="rounded p-1 lg:hidden" onClick={() => dispatch(closeSidebar())} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAV[user.role].map((group) => (
            <div key={group.title}>
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-fg/60">{group.title}</p>
              <ul className="space-y-0.5">
                {group.items.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={isActive(href) ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                        isActive(href) ? "bg-sidebar-active font-medium text-white shadow-[inset_2px_0_0_var(--brand)]" : "hover:bg-sidebar-active/60 hover:text-white",
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-brand text-sm font-semibold text-brand-fg">{initials(user.name)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-xs">{ROLE_LABEL[user.role]}</p>
            </div>
            <button onClick={signOut} className="rounded-lg p-2 hover:bg-sidebar-active hover:text-white" aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur sm:px-6">
        <GlobalProgress />
        <button className="rounded-lg p-2 text-muted hover:bg-surface-2 lg:hidden" onClick={() => dispatch(toggleSidebar())} aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <p className="hidden text-sm text-muted sm:block">
          Welcome back, <span className="font-medium text-fg">{user.name.split(" ")[0]}</span>
        </p>
        <div className="ml-auto flex items-center gap-1">
          <NotificationBell />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
