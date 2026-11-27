import type { Metadata } from "next";
import { CustomerRequestsPage } from "@/features/requests/CustomerRequestsPage";

export const metadata: Metadata = { title: "Deposits & withdrawals" };

export default function Page() {
  return <CustomerRequestsPage />;
}
