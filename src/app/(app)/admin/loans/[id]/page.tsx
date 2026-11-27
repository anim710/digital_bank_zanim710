import type { Metadata } from "next";
import { LoanDetailPage } from "@/features/loans/LoanDetailPage";

export const metadata: Metadata = { title: "Loan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LoanDetailPage id={id} />;
}
