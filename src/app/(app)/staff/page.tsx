import type { Metadata } from "next";
import { BankDashboard } from "@/features/dashboard/BankDashboard";

export const metadata: Metadata = { title: "Operations" };

export default function Page() {
  return <BankDashboard variant="staff" />;
}
