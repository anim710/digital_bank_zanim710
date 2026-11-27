import type { Metadata } from "next";
import { ProfilePage } from "@/features/settings/ProfilePage";

export const metadata: Metadata = { title: "Profile & security" };

export default function Page() {
  return <ProfilePage />;
}
