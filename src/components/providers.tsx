"use client";

import { useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { ThemeProvider } from "next-themes";
import { makeStore } from "@/store";
import type { SessionUser } from "@/lib/types";
import { Toaster } from "./shell/Toaster";

export function Providers({ user, children }: { user: SessionUser | null; children: ReactNode }) {
  const [store] = useState(() => makeStore(user));
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Provider store={store}>
        {children}
        <Toaster />
      </Provider>
    </ThemeProvider>
  );
}
