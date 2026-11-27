import type { Metadata } from "next";
import { BankDashboard } from "@/features/dashboard/BankDashboard";

export const metadata: Metadata = { title: "Admin dashboard" };

export default function Page() {
  return <BankDashboard variant="admin" />;
}
