import { randomInt } from "node:crypto";

// Crockford base32: no I, L, O, U, so references are easy to read aloud and type.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function randomCode(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

/** Unique, human-readable transaction ID, e.g. TXN-20261127-7KQ2M9XA. Uniqueness is enforced by a DB constraint. */
export function transactionReference(now = new Date()): string {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  return `TXN-${day}-${randomCode(8)}`;
}

export function loanReference(): string {
  return `LN-${randomCode(8)}`;
}

/** 10-digit account number starting with the bank prefix 40. */
export function newAccountNumber(): string {
  return `40${randomInt(0, 100_000_000).toString().padStart(8, "0")}`;
}
