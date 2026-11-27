import type { Metadata } from "next";
import { CustomerAccountsPage } from "@/features/accounts/CustomerAccountsPage";

export const metadata: Metadata = { title: "Accounts" };

export default function Page() {
  return <CustomerAccountsPage />;
}
