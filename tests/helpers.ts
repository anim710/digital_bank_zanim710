import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createDb, type Db } from "@/server/db";
import type { Actor } from "@/server/authz";
import type { AccountType, KycStatus, Role } from "@/generated/prisma/enums";
import { AppError } from "@/server/errors";
import { newAccountNumber } from "@/server/ids";
import { DEFAULT_SETTINGS } from "@/server/services/settings";

export const PIN = "1234";
export const PASSWORD = "Password123!";
// Low bcrypt cost keeps the suite fast; production uses 12 rounds.
const pinHash = bcrypt.hashSync(PIN, 4);
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

export function testDb(): Db {
  return createDb(process.env.DATABASE_URL!);
}

export async function resetDb(db: Db, settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
  await db.$executeRawUnsafe(`
    TRUNCATE "LedgerEntry", "DepositWithdrawalRequest", "LoanInstallment", "LoanNote", "Transaction", "Loan",
             "Notification", "OtpChallenge", "Account", "BankSettings", "User" CASCADE`);
  await db.bankSettings.create({
    data: { id: 1, ...DEFAULT_SETTINGS, minimumBalance: 0n, transferFee: 0n, ...settings },
  });
}

export async function makeUser(
  db: Db,
  role: Role = "CUSTOMER",
  opts: { kycStatus?: KycStatus; withPin?: boolean; name?: string } = {},
): Promise<Actor> {
  const name = opts.name ?? `${role.toLowerCase()} ${randomUUID().slice(0, 6)}`;
  const user = await db.user.create({
    data: {
      name,
      email: `${randomUUID()}@test.local`,
      passwordHash,
      pinHash: opts.withPin === false ? null : pinHash,
      role,
      kycStatus: opts.kycStatus ?? "VERIFIED",
    },
  });
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export async function makeAccount(db: Db, owner: Actor, balance: bigint, type: AccountType = "SAVINGS") {
  return db.account.create({
    data: {
      ownerId: owner.id,
      type,
      balance,
      accountNumber: newAccountNumber(),
      // Old enough that "new account" fraud rules don't fire unless a test wants them to.
      createdAt: new Date(Date.now() - 90 * 86_400_000),
    },
  });
}

export async function balanceOf(db: Db, accountId: string): Promise<bigint> {
  return (await db.account.findUniqueOrThrow({ where: { id: accountId }, select: { balance: true } })).balance;
}

/** Asserts that `promise` rejects with an AppError carrying the given code (or HTTP status). */
export async function expectCode(promise: Promise<unknown>, code: string | number): Promise<void> {
  try {
    await promise;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    const actual = typeof code === "number" ? error.status : error.code;
    if (actual !== code) throw new Error(`Expected ${code} but got ${actual}: ${error.message}`);
    return;
  }
  throw new Error(`Expected rejection with ${code}, but the call succeeded`);
}
