"use client";

import { useAppSelector } from "@/store";
import { ROLE_HOME } from "./roles";

/** "/admin" | "/staff" | "/customer" for the signed-in user, so shared views can build links into their own area. */
export function useAreaBase(): string {
  const role = useAppSelector((s) => s.auth.user?.role);
  return role ? ROLE_HOME[role] : "";
}

export function useRole() {
  return useAppSelector((s) => s.auth.user?.role);
}
