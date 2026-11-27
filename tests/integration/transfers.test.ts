import { after, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { transferFunds } from "@/server/services/transfers";
import { issueOtp } from "@/server/services/security";
import { balanceOf, expectCode, makeAccount, makeUser, PIN, resetDb, testDb } from "../helpers";

const db = testDb();
after(() => db.$disconnect());

describe("fund transfers", () => {
  beforeEach(() => resetDb(db, { transferFee: 50n }));

  test("moves money atomically with two ledger rows, a fee and notifications", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 100_000n);
    const to = await makeAccount(db, bob, 5_000n);

    const { transaction, replayed } = await transferFunds(db, alice, {
      fromAccountId: from.id,
      toAccountNumber: to.accountNumber,
      amount: 25_000n,
      description: "Rent",
      pin: PIN,
    });

    assert.equal(replayed, false);
    assert.match(transaction.reference, /^TXN-\d{8}-[0-9A-Z]{8}$/);
    assert.equal(transaction.status, "COMPLETED");
    assert.equal(transaction.fee, 50n);
    assert.equal(await balanceOf(db, from.id), 100_000n - 25_050n);
    assert.equal(await balanceOf(db, to.id), 30_000n);

    const entries = await db.ledgerEntry.findMany({ where: { transactionId: transaction.id } });
    assert.equal(entries.length, 2, "sender and receiver each get a ledger record");
    assert.deepEqual(entries.map((e) => e.direction).sort(), ["CREDIT", "DEBIT"]);
    assert.equal(await db.notification.count({ where: { userId: bob.id, kind: "MONEY_IN" } }), 1);
  });

  test("own-account transfers are free", async () => {
    const alice = await makeUser(db);
    const a = await makeAccount(db, alice, 10_000n);
    const b = await makeAccount(db, alice, 0n, "CURRENT");
    const { transaction } = await transferFunds(db, alice, { fromAccountId: a.id, toAccountNumber: b.accountNumber, amount: 10_000n, pin: PIN });
    assert.equal(transaction.fee, 0n);
    assert.equal(await balanceOf(db, a.id), 0n);
  });

  test("insufficient funds leaves both balances and the ledger untouched", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 1_000n);
    const to = await makeAccount(db, bob, 0n);
    await expectCode(
      transferFunds(db, alice, { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 1_000n, pin: PIN }),
      "INSUFFICIENT_FUNDS",
    );
    assert.equal(await balanceOf(db, from.id), 1_000n);
    assert.equal(await balanceOf(db, to.id), 0n);
    assert.equal(await db.transaction.count(), 0);
    assert.equal(await db.ledgerEntry.count(), 0);
  });

  test("concurrent transfers can never overdraw an account", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 10_000n);
    const to = await makeAccount(db, bob, 0n);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        transferFunds(db, alice, { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 3_000n, pin: PIN }),
      ),
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    // 3 x (3000 + 50 fee) = 9150 <= 10000; a 4th would need 12200.
    assert.equal(ok, 3);
    assert.equal(await balanceOf(db, from.id), 10_000n - 3n * 3_050n);
    assert.equal(await balanceOf(db, to.id), 9_000n);
  });

  test("a retried request with the same Idempotency-Key creates exactly one transfer", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 100_000n);
    const to = await makeAccount(db, bob, 0n);
    const input = { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 1_000n, pin: PIN };

    const [first, second] = await Promise.all([
      transferFunds(db, alice, input, "key-12345678"),
      transferFunds(db, alice, input, "key-12345678"),
    ]);
    const third = await transferFunds(db, alice, input, "key-12345678");
    assert.equal(first.transaction.id, second.transaction.id);
    assert.equal(third.transaction.id, first.transaction.id);
    assert.equal(third.replayed, true);
    assert.equal(await db.transaction.count(), 1);
    assert.equal(await balanceOf(db, to.id), 1_000n);
  });

  test("rejects a wrong PIN and locks after five attempts", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 100_000n);
    const to = await makeAccount(db, bob, 0n);
    const input = { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 100n, pin: "9999" };
    for (let i = 0; i < 4; i++) await expectCode(transferFunds(db, alice, input), "INVALID_PIN");
    await expectCode(transferFunds(db, alice, input), "PIN_LOCKED");
    // Even the right PIN is refused while locked.
    await expectCode(transferFunds(db, alice, { ...input, pin: PIN }), "PIN_LOCKED");
  });

  test("cannot debit an account the caller does not own", async () => {
    const alice = await makeUser(db);
    const mallory = await makeUser(db);
    const victim = await makeAccount(db, alice, 100_000n);
    const drop = await makeAccount(db, mallory, 0n);
    await expectCode(
      transferFunds(db, mallory, { fromAccountId: victim.id, toAccountNumber: drop.accountNumber, amount: 100n, pin: PIN }),
      404,
    );
    assert.equal(await balanceOf(db, victim.id), 100_000n);
  });

  test("respects account status, KYC and recipient validity", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 100_000n);
    const to = await makeAccount(db, bob, 0n);
    const send = (actor = alice, accountNumber = to.accountNumber) =>
      transferFunds(db, actor, { fromAccountId: from.id, toAccountNumber: accountNumber, amount: 100n, pin: PIN });

    await expectCode(send(alice, "4099999999"), "RECIPIENT_NOT_FOUND");
    await db.account.update({ where: { id: to.id }, data: { status: "FROZEN" } });
    await expectCode(send(), "RECIPIENT_UNAVAILABLE");
    await db.account.update({ where: { id: to.id }, data: { status: "ACTIVE" } });
    await db.account.update({ where: { id: from.id }, data: { status: "FROZEN" } });
    await expectCode(send(), "ACCOUNT_NOT_ACTIVE");
    await db.account.update({ where: { id: from.id }, data: { status: "ACTIVE" } });
    await db.user.update({ where: { id: alice.id }, data: { kycStatus: "PENDING" } });
    await expectCode(send(), "KYC_REQUIRED");
  });

  test("enforces single and daily limits, including per-account overrides", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 10_000_000n);
    const to = await makeAccount(db, bob, 0n);
    await db.account.update({ where: { id: from.id }, data: { singleTxnLimit: 50_000n, dailyLimit: 80_000n } });
    const send = (amount: bigint) =>
      transferFunds(db, alice, { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount, pin: PIN });

    await expectCode(send(50_001n), "LIMIT_SINGLE");
    await send(50_000n);
    await expectCode(send(30_001n), "LIMIT_DAILY");
    await send(30_000n);
  });

  test("requires a valid one-time code at or above the 2FA threshold", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 10_000_000n);
    const to = await makeAccount(db, bob, 0n);
    const input = { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 100_000n, pin: PIN };

    await expectCode(transferFunds(db, alice, input), "OTP_REQUIRED");
    const { challengeId } = await issueOtp(db, alice, "TRANSFER");
    await expectCode(transferFunds(db, alice, { ...input, otp: { challengeId, code: "000000" } }), "OTP_INVALID");

    // The code is "delivered" through the notification centre.
    const message = await db.notification.findFirstOrThrow({ where: { userId: alice.id, kind: "SECURITY" }, orderBy: { createdAt: "desc" } });
    const code = message.body.match(/\d{6}/)![0];
    const { transaction } = await transferFunds(db, alice, { ...input, otp: { challengeId, code } });
    assert.equal(transaction.status, "COMPLETED");
    // Single use.
    await expectCode(transferFunds(db, alice, { ...input, otp: { challengeId, code } }), "OTP_EXPIRED");
  });

  test("flags suspicious transfers for admin review", async () => {
    const admin = await makeUser(db, "ADMIN");
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const from = await makeAccount(db, alice, 900_000n);
    const to = await makeAccount(db, bob, 0n);
    await db.bankSettings.update({ where: { id: 1 }, data: { otpThreshold: 10_000_000n } });

    const { transaction } = await transferFunds(db, alice, { fromAccountId: from.id, toAccountNumber: to.accountNumber, amount: 600_000n, pin: PIN });
    assert.equal(transaction.flagged, true);
    assert.match(transaction.flagReason ?? "", /Large transaction/);
    assert.equal(await db.notification.count({ where: { userId: admin.id, kind: "REVIEW" } }), 1);
  });

  test("only customers can initiate transfers", async () => {
    const staff = await makeUser(db, "STAFF");
    await expectCode(transferFunds(db, staff, { fromAccountId: "x", toAccountNumber: "x", amount: 1n, pin: PIN }), 403);
  });
});
