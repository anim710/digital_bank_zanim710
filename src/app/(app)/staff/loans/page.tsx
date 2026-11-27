import type { Metadata } from "next";
import { LoansPage } from "@/features/loans/LoansPage";

export const metadata: Metadata = { title: "Loan applications" };

export default function Page() {
  return <LoansPage />;
}
