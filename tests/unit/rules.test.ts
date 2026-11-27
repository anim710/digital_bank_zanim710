import { test } from "node:test";
import assert from "node:assert/strict";
import { assertDebitAllowed, assessRisk, buildSchedule, type DebitCheck } from "@/server/services/rules";
import { AppError } from "@/server/errors";

const base: DebitCheck = {
  balance: 100_000n,
  amount: 10_000n,
  fee: 50n,
  minimumBalance: 1_000n,
  singleLimit: 50_000n,
  daily: { limit: 60_000n, spentToday: 0n },
};

function codeOf(check: DebitCheck): string | undefined {
  try {
    assertDebitAllowed(check);
    return undefined;
  } catch (e) {
    assert.ok(e instanceof AppError);
    return e.code;
  }
}

test("debit rules accept a valid debit", () => {
  assert.equal(codeOf(base), undefined);
});

test("debit rules reject each violation with a stable code", () => {
  assert.equal(codeOf({ ...base, amount: 0n }), "INVALID_AMOUNT");
  assert.equal(codeOf({ ...base, amount: 50_001n }), "LIMIT_SINGLE");
  assert.equal(codeOf({ ...base, daily: { limit: 60_000n, spentToday: 55_000n } }), "LIMIT_DAILY");
  assert.equal(codeOf({ ...base, balance: 10_049n }), "INSUFFICIENT_FUNDS");
  assert.equal(codeOf({ ...base, balance: 11_000n }), "MINIMUM_BALANCE");
  // Exactly reaching the minimum is allowed.
  assert.equal(codeOf({ ...base, balance: 11_050n }), undefined);
});

test("risk rules flag large, fast, draining and new-account activity", () => {
  const calm = { amount: 10_000n, balanceBefore: 1_000_000n, largeThreshold: 500_000n, recentOutgoingCount: 0, isNewCounterparty: false, accountAgeDays: 400 };
  assert.deepEqual(assessRisk(calm), []);
  assert.equal(assessRisk({ ...calm, amount: 500_000n }).length, 1);
  assert.match(assessRisk({ ...calm, recentOutgoingCount: 5 })[0], /velocity/);
  assert.match(assessRisk({ ...calm, isNewCounterparty: true, amount: 200_000n, balanceBefore: 300_000n })[0], /first-time/);
  assert.match(assessRisk({ ...calm, accountAgeDays: 2, amount: 600_000n }).join(), /opened less than/);
});

test("amortisation schedule repays exactly the principal", () => {
  for (const [principal, bps, months] of [
    [1_000_000n, 1199, 12],
    [25_000_000n, 675, 240],
    [50_000n, 0, 7],
    [123_456n, 850, 1],
  ] as const) {
    const schedule = buildSchedule(principal, bps, months, new Date("2026-01-31T00:00:00Z"));
    assert.equal(schedule.length, months);
    assert.equal(schedule.reduce((s, i) => s + i.principal, 0n), principal);
    for (const i of schedule) {
      assert.ok(i.amount > 0n, "every instalment is positive");
      assert.equal(i.amount, i.principal + i.interest);
    }
  }
});

test("schedule payment matches the standard annuity formula", () => {
  // $10,000 at 12% APR over 12 months -> $888.49/month
  const schedule = buildSchedule(1_000_000n, 1200, 12, new Date("2026-01-01T00:00:00Z"));
  assert.equal(schedule[0].amount, 88_849n);
  assert.equal(schedule[0].interest, 10_000n);
});
