// Pure business rules (no I/O) so they can be unit-tested exhaustively.
import { formatMoney } from "@/lib/money";
import { rejected } from "../errors";

export type DebitCheck = {
  balance: bigint;
  amount: bigint;
  fee: bigint;
  minimumBalance: bigint;
  singleLimit: bigint;
  /** Undefined when the debit does not count toward the daily transfer limit (withdrawals, repayments). */
  daily?: { limit: bigint; spentToday: bigint };
};

/** Throws a 422 with a stable code for the first rule the debit violates. */
export function assertDebitAllowed(c: DebitCheck): void {
  if (c.amount <= 0n) throw rejected("Amount must be greater than zero", "INVALID_AMOUNT");
  if (c.amount > c.singleLimit) {
    throw rejected(`Amount exceeds the single transaction limit of ${formatMoney(c.singleLimit)}`, "LIMIT_SINGLE");
  }
  if (c.daily && c.daily.spentToday + c.amount > c.daily.limit) {
    const remaining = c.daily.limit - c.daily.spentToday;
    throw rejected(
      `Amount exceeds your daily transfer limit. Remaining today: ${formatMoney(remaining > 0n ? remaining : 0n)}`,
      "LIMIT_DAILY",
    );
  }
  const total = c.amount + c.fee;
  if (c.balance < total) throw rejected("Insufficient funds for this transaction", "INSUFFICIENT_FUNDS");
  if (c.balance - total < c.minimumBalance) {
    throw rejected(
      `This would take the balance below the required minimum of ${formatMoney(c.minimumBalance)}`,
      "MINIMUM_BALANCE",
    );
  }
}

export type RiskContext = {
  amount: bigint;
  balanceBefore: bigint;
  largeThreshold: bigint;
  /** Outgoing debits from the same account in the last 10 minutes (excluding this one). */
  recentOutgoingCount: number;
  /** True when this account has never sent money to the counterparty before. */
  isNewCounterparty: boolean;
  accountAgeDays: number;
};

export const VELOCITY_LIMIT = 5;
const NEW_ACCOUNT_DAYS = 7;
const NEW_ACCOUNT_AMOUNT = 5_000_00n;
const DRAIN_MIN_AMOUNT = 1_000_00n;

/** Rule-based suspicious-activity detection. Returns human-readable reasons; empty means not suspicious. */
export function assessRisk(c: RiskContext): string[] {
  const reasons: string[] = [];
  if (c.amount >= c.largeThreshold) reasons.push(`Large transaction (at or above ${formatMoney(c.largeThreshold)})`);
  if (c.recentOutgoingCount >= VELOCITY_LIMIT) {
    reasons.push(`High velocity: ${c.recentOutgoingCount + 1} outgoing transactions within 10 minutes`);
  }
  if (c.isNewCounterparty && c.amount >= DRAIN_MIN_AMOUNT && c.amount * 2n >= c.balanceBefore) {
    reasons.push("Half or more of the balance sent to a first-time recipient");
  }
  if (c.accountAgeDays < NEW_ACCOUNT_DAYS && c.amount >= NEW_ACCOUNT_AMOUNT) {
    reasons.push(`Large transfer from an account opened less than ${NEW_ACCOUNT_DAYS} days ago`);
  }
  return reasons;
}

export type Installment = { number: number; dueDate: Date; principal: bigint; interest: bigint; amount: bigint };

/**
 * Standard amortising schedule. Interest is computed on the outstanding balance each month and rounded
 * to the cent; the final instalment absorbs rounding so principal always sums exactly to `principal`.
 */
export function buildSchedule(principal: bigint, annualRateBps: number, months: number, start: Date): Installment[] {
  if (principal <= 0n || months < 1) throw new Error("Invalid loan terms");
  const monthlyRate = annualRateBps / 10_000 / 12;
  const payment =
    monthlyRate === 0
      ? (principal + BigInt(months) - 1n) / BigInt(months)
      : BigInt(Math.round((Number(principal) * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months))));

  const schedule: Installment[] = [];
  let remaining = principal;
  for (let n = 1; n <= months; n++) {
    // interest = remaining * bps / 120000, rounded half-up in integer math
    const interest = (remaining * BigInt(annualRateBps) + 60_000n) / 120_000n;
    let principalPart = payment - interest;
    if (n === months || principalPart > remaining) principalPart = remaining;
    if (principalPart < 0n) principalPart = 0n;
    remaining -= principalPart;
    const dueDate = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, start.getUTCDate()));
    schedule.push({ number: n, dueDate, principal: principalPart, interest, amount: principalPart + interest });
  }
  return schedule;
}

export const DEFAULT_LOAN_RATES_BPS = {
  PERSONAL: 1199,
  HOME: 675,
  AUTO: 849,
  EDUCATION: 550,
  BUSINESS: 999,
} as const;
