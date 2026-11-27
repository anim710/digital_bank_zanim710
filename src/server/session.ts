import "server-only";
import { auth } from "@/auth";
import { getDb } from "./db";
import { unauthorized } from "./errors";
import type { Actor } from "./authz";

/**
 * Resolves the caller from the session cookie and re-loads them from the database, so a user who was
 * blocked or deactivated after logging in is rejected immediately even though their JWT is still valid.
 */
export async function getActor(): Promise<Actor> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw unauthorized();
  const user = await getDb().user.findUnique({
    where: { id },
    select: { id: true, role: true, name: true, email: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") throw unauthorized("Your session is no longer valid. Please sign in again.");
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}
