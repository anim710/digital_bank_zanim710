import type { Metadata } from "next";
import { LoanApplyPage } from "@/features/loans/LoanApplyPage";

export const metadata: Metadata = { title: "Apply for a loan" };

export default function Page() {
  return <LoanApplyPage />;
}
