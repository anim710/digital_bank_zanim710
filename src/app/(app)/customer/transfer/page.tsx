import type { Metadata } from "next";
import { TransferPage } from "@/features/transactions/TransferPage";

export const metadata: Metadata = { title: "Transfer money" };

export default function Page() {
  return <TransferPage />;
}
