import "server-only";
import type { Db, Tx } from "../db";
import { isBackOffice, requireRole, type Actor } from "../authz";

export const DEFAULT_SETTINGS = {
  dailyTransferLimit: 25_000_00n,
  maxSingleTransaction: 10_000_00n,
  minimumBalance: 10_00n,
  transferFee: 50n,
  otpThreshold: 1_000_00n,
  largeTxnThreshold: 5_000_00n,
};

export type SettingsInput = typeof DEFAULT_SETTINGS;

export async function getSettings(db: Db | Tx) {
  const existing = await db.bankSettings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return db.bankSettings.upsert({ where: { id: 1 }, create: { id: 1, ...DEFAULT_SETTINGS }, update: {} });
}

/** Customers get only the limits they transact under: knowing the fraud-alert threshold would let them stay just below it. */
export async function getSettingsFor(db: Db, actor: Actor) {
  const settings = await getSettings(db);
  if (isBackOffice(actor)) return settings;
  // Allowlist, so a setting added later stays back-office only unless listed here.
  const { dailyTransferLimit, maxSingleTransaction, minimumBalance, transferFee, otpThreshold, updatedAt } = settings;
  return { dailyTransferLimit, maxSingleTransaction, minimumBalance, transferFee, otpThreshold, updatedAt };
}

export async function updateSettings(db: Db, actor: Actor, input: SettingsInput) {
  requireRole(actor, "ADMIN");
  return db.bankSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...input, updatedById: actor.id },
    update: { ...input, updatedById: actor.id },
  });
}
