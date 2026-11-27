import { requirePageRole } from "@/server/page-guard";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole("STAFF", "ADMIN");
  return children;
}
