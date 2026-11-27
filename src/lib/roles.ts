import type { Role } from "@/generated/prisma/enums";

export const ROLE_HOME: Record<Role, string> = {
  ADMIN: "/admin",
  STAFF: "/staff",
  CUSTOMER: "/customer",
};

export const homeFor = (role: Role) => ROLE_HOME[role];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  STAFF: "Bank Staff",
  CUSTOMER: "Customer",
};
