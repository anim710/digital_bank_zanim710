import "server-only";
import type { Db, Tx } from "../db";
import { requireRole, type Actor } from "../authz";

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

export async function updateSettings(db: Db, actor: Actor, input: SettingsInput) {
  requireRole(actor, "ADMIN");
  return db.bankSettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...input, updatedById: actor.id },
    update: { ...input, updatedById: actor.id },
  });
}
