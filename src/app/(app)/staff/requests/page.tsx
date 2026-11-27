import type { Metadata } from "next";
import { ReviewRequestsPage } from "@/features/requests/ReviewRequestsPage";

export const metadata: Metadata = { title: "Cash requests" };

export default function Page() {
  return <ReviewRequestsPage />;
}
