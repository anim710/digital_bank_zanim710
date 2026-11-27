import "server-only";
import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import type { AccountType, KycStatus, UserStatus } from "@/generated/prisma/enums";
import type { Db } from "../db";
import { requireRole, type Actor } from "../authz";
import { conflict, notFound } from "../errors";
import { BCRYPT_ROUNDS } from "./security";
import { openAccount } from "./accounts";
import { notify } from "./notifications";

export type RegisterCustomerInput = {
  name: string;
  email: string;
  phone: string;
  address: string;
  nationalId: string;
  dateOfBirth: string;
  password: string;
  initialAccountType?: AccountType;
};

export async function registerCustomer(db: Db, actor: Actor, input: RegisterCustomerInput) {
  requireRole(actor, "ADMIN", "STAFF");
  const email = input.email.toLowerCase();
  const clash = await db.user.findFirst({
    where: { OR: [{ email }, { nationalId: input.nationalId }] },
    select: { email: true },
  });
  if (clash) {
    throw conflict(
      clash.email === email ? "A user with this email already exists" : "A customer with this national ID already exists",
      "DUPLICATE_CUSTOMER",
    );
  }
  const customer = await db.user.create({
    data: {
      name: input.name,
      email,
      phone: input.phone,
      address: input.address,
      nationalId: input.nationalId,
      dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00.000Z`),
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      role: "CUSTOMER",
      createdById: actor.id,
    },
  });
  const account = input.initialAccountType
    ? await openAccount(db, actor, { ownerId: customer.id, type: input.initialAccountType })
    : null;
  return { customer, account };
}

export async function listCustomers(
  db: Db,
  actor: Actor,
  q: { q?: string; status?: UserStatus; kycStatus?: KycStatus; page: number; pageSize: number },
) {
  requireRole(actor, "ADMIN", "STAFF");
  const term = q.q?.trim();
  const where: Prisma.UserWhereInput = {
    role: "CUSTOMER",
    status: q.status,
    kycStatus: q.kycStatus,
    ...(term
      ? {
          OR: [
            { name: { contains: term, mode: "insensitive" } },
            { email: { contains: term, mode: "insensitive" } },
            { phone: { contains: term } },
            { accounts: { some: { accountNumber: { contains: term } } } },
          ],
        }
      : {}),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        kycStatus: true,
        createdAt: true,
        accounts: { select: { balance: true } },
      },
    }),
    db.user.count({ where }),
  ]);
  const items = users.map(({ accounts, ...u }) => ({
    ...u,
    accountCount: accounts.length,
    totalBalance: accounts.reduce((sum, a) => sum + a.balance, 0n),
  }));
  return { items, total };
}

export async function getCustomer(db: Db, actor: Actor, id: string) {
  requireRole(actor, "ADMIN", "STAFF");
  const customer = await db.user.findFirst({
    where: { id, role: "CUSTOMER" },
    include: {
      accounts: { orderBy: { createdAt: "asc" } },
      loans: { orderBy: { createdAt: "desc" }, select: { id: true, reference: true, type: true, status: true, principal: true, outstanding: true, createdAt: true } },
      verifiedBy: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
  });
  if (!customer) throw notFound("Customer not found");
  return customer;
}

/** Admin-only: activate, deactivate or block a customer. Blocked/inactive users are rejected on every request. */
export async function setCustomerStatus(db: Db, actor: Actor, id: string, status: UserStatus) {
  requireRole(actor, "ADMIN");
  const customer = await db.user.findFirst({ where: { id, role: "CUSTOMER" }, select: { id: true } });
  if (!customer) throw notFound("Customer not found");
  const updated = await db.user.update({ where: { id }, data: { status } });
  await notify(db, id, {
    title: "Profile status changed",
    body: `Your online banking profile is now ${status.toLowerCase()}.`,
    kind: "SECURITY",
  });
  return updated;
}

/** Staff identity (KYC) verification. Money cannot leave an unverified customer's accounts. */
export async function verifyCustomer(db: Db, actor: Actor, id: string, decision: "VERIFIED" | "REJECTED") {
  requireRole(actor, "ADMIN", "STAFF");
  const customer = await db.user.findFirst({ where: { id, role: "CUSTOMER" }, select: { id: true } });
  if (!customer) throw notFound("Customer not found");
  const updated = await db.user.update({
    where: { id },
    data: { kycStatus: decision, verifiedById: actor.id, verifiedAt: new Date() },
  });
  await notify(db, id, {
    title: decision === "VERIFIED" ? "Identity verified" : "Identity verification failed",
    body:
      decision === "VERIFIED"
        ? "Your identity has been verified. All banking features are now available."
        : "We could not verify your identity. Please visit a branch with valid documents.",
    kind: "SECURITY",
  });
  return updated;
}
