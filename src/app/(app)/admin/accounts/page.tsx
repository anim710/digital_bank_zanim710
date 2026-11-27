import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminAccountsPage } from "@/features/accounts/AdminAccountsPage";

export const metadata: Metadata = { title: "Bank accounts" };

export default function Page() {
  return (
    <Suspense>
      <AdminAccountsPage />
    </Suspense>
  );
}
