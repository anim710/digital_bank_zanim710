import { requirePageRole } from "@/server/page-guard";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole("CUSTOMER");
  return children;
}
