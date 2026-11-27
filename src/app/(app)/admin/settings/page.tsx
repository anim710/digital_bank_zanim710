import type { Metadata } from "next";
import { AdminSettingsPage } from "@/features/settings/AdminSettingsPage";

export const metadata: Metadata = { title: "Limits & fees" };

export default function Page() {
  return <AdminSettingsPage />;
}
