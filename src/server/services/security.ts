import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Db } from "../db";
import { env } from "../env";
import { rejected, tooManyRequests } from "../errors";
import type { Actor } from "../authz";
import { notify } from "./notifications";

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_MINUTES = 15;
const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_SECONDS = 30;
export const BCRYPT_ROUNDS = 12;

export const OTP_PURPOSES = ["TRANSFER"] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export async function getProfile(db: Db, actor: Actor) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      phone: true,
      address: true,
      kycStatus: true,
      createdAt: true,
      pinHash: true,
    },
  });
  const { pinHash, ...profile } = user;
  return { ...profile, hasPin: pinHash !== null };
}

/** Verifies the transaction PIN with a DB-backed lockout so it cannot be brute-forced across instances. */
export async function verifyPin(db: Db, userId: string, pin: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { pinHash: true, failedPinAttempts: true, pinLockedUntil: true },
  });
  if (!user.pinHash) throw rejected("Set a transaction PIN in your profile before making transactions", "PIN_NOT_SET");
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    throw rejected("Transaction PIN is temporarily locked after too many attempts. Try again later.", "PIN_LOCKED");
  }
  if (await bcrypt.compare(pin, user.pinHash)) {
    if (user.failedPinAttempts > 0) {
      await db.user.update({ where: { id: userId }, data: { failedPinAttempts: 0, pinLockedUntil: null } });
    }
    return;
  }
  const attempts = user.failedPinAttempts + 1;
  const locked = attempts >= MAX_PIN_ATTEMPTS;
  await db.user.update({
    where: { id: userId },
    data: {
      failedPinAttempts: locked ? 0 : attempts,
      pinLockedUntil: locked ? new Date(Date.now() + PIN_LOCK_MINUTES * 60_000) : null,
    },
  });
  if (locked) throw rejected(`Too many incorrect PIN attempts. PIN locked for ${PIN_LOCK_MINUTES} minutes.`, "PIN_LOCKED");
  throw rejected(`Incorrect transaction PIN (${MAX_PIN_ATTEMPTS - attempts} attempts left)`, "INVALID_PIN");
}

export async function setPin(db: Db, actor: Actor, password: string, newPin: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw rejected("Your account password is incorrect", "INVALID_PASSWORD");
  }
  await db.user.update({
    where: { id: actor.id },
    data: { pinHash: await bcrypt.hash(newPin, BCRYPT_ROUNDS), failedPinAttempts: 0, pinLockedUntil: null },
  });
  await notify(db, actor.id, {
    title: "Transaction PIN updated",
    body: "Your transaction PIN was changed. If this wasn't you, contact the bank immediately.",
    kind: "SECURITY",
  });
}

function hashCode(userId: string, purpose: string, code: string): Buffer {
  return createHmac("sha256", env().AUTH_SECRET).update(`${userId}:${purpose}:${code}`).digest();
}

/**
 * Issues a 6-digit one-time code for step-up verification. Delivery is simulated through the in-app
 * notification centre (standing in for SMS/email in this assessment build).
 */
export async function issueOtp(db: Db, actor: Actor, purpose: OtpPurpose) {
  const recent = await db.otpChallenge.findFirst({
    where: { userId: actor.id, purpose, createdAt: { gt: new Date(Date.now() - OTP_RESEND_SECONDS * 1000) } },
    select: { id: true },
  });
  if (recent) throw tooManyRequests(`Please wait ${OTP_RESEND_SECONDS} seconds before requesting another code`);

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);
  const challenge = await db.otpChallenge.create({
    data: { userId: actor.id, purpose, codeHash: hashCode(actor.id, purpose, code).toString("hex"), expiresAt },
    select: { id: true, expiresAt: true },
  });
  await notify(db, actor.id, {
    title: "Your verification code",
    body: `Your one-time code is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. Never share this code.`,
    kind: "SECURITY",
  });
  return { challengeId: challenge.id, expiresAt: challenge.expiresAt };
}

export type OtpProof = { challengeId: string; code: string };

export async function verifyOtp(db: Db, userId: string, purpose: OtpPurpose, proof: OtpProof | undefined) {
  if (!proof) throw rejected("This operation requires a one-time verification code", "OTP_REQUIRED");
  const challenge = await db.otpChallenge.findFirst({ where: { id: proof.challengeId, userId, purpose } });
  if (!challenge || challenge.consumedAt || challenge.expiresAt < new Date()) {
    throw rejected("The verification code has expired. Request a new one.", "OTP_EXPIRED");
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    throw rejected("Too many incorrect attempts. Request a new code.", "OTP_LOCKED");
  }
  const expected = Buffer.from(challenge.codeHash, "hex");
  if (!timingSafeEqual(expected, hashCode(userId, purpose, proof.code))) {
    await db.otpChallenge.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
    throw rejected("Incorrect verification code", "OTP_INVALID");
  }
  // Conditional update makes the code single-use even under concurrent submissions.
  const { count } = await db.otpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (count === 0) throw rejected("The verification code has already been used", "OTP_EXPIRED");
}
