import type { Role } from "@/generated/prisma/enums";
import { forbidden } from "./errors";

/** The authenticated caller, re-loaded from the database on every request (never trusted from the client). */
export type Actor = { id: string; role: Role; name: string; email: string };

export function requireRole(actor: Actor, ...roles: Role[]): void {
  if (!roles.includes(actor.role)) throw forbidden();
}

export const isBackOffice = (actor: Actor) => actor.role === "ADMIN" || actor.role === "STAFF";
