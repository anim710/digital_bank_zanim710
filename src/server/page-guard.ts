import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { homeFor } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";

/** Server-side page guard (defence in depth behind proxy.ts; the API enforces authorization independently). */
export async function requirePageRole(...roles: Role[]) {
  const session = await auth();
  const user = session?.user;
  if (!user?.role) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeFor(user.role));
  return user;
}
