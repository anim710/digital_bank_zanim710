import { after, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createRequest, reviewRequest } from "@/server/services/requests";
import { applyForLoan, decideLoan, disburseLoan, forwardLoan, getLoan, repayLoan } from "@/server/services/loans";
import { getTransaction, listTransactions, reverseTransfer } from "@/server/services/transactions";
import { transferFunds } from "@/server/services/transfers";
import { updateAccount } from "@/server/services/accounts";
import { updateSettings, DEFAULT_SETTINGS } from "@/server/services/settings";
import { balanceOf, expectCode, makeAccount, makeUser, PIN, resetDb, testDb } from "../helpers";

const db = testDb();
after(() => db.$disconnect());
beforeEach(() => resetDb(db));

describe("deposit & withdrawal requests", () => {
  test("a deposit only reaches the balance after staff approval", async () => {
    const staff = await makeUser(db, "STAFF");
    const alice = await makeUser(db);
    const account = await makeAccount(db, alice, 0n);

    const request = await createRequest(db, alice, { accountId: account.id, type: "DEPOSIT", amount: 50_000n });
    assert.equal(request.status, "PENDING");
    assert.equal(await balanceOf(db, account.id), 0n);
    const pendingTxn = await db.transaction.findUniqueOrThrow({ where: { id: request.transactionId } });
    assert.equal(pendingTxn.status, "PENDING");

    await expectCode(reviewRequest(db, alice, request.id, { decision: "APPROVE" }), 403);
    await reviewRequest(db, staff, request.id, { decision: "APPROVE" });
    assert.equal(await balanceOf(db, account.id), 50_000n);
    assert.equal((await db.transaction.findUniqueOrThrow({ where: { id: request.transactionId } })).status, "COMPLETED");
    await expectCode(reviewRequest(db, staff, request.id, { decision: "REJECT" }), "ALREADY_REVIEWED");
  });

  test("a rejected withdrawal fails its transaction and keeps the money", async () => {
    const staff = await makeUser(db, "STAFF");
    const alice = await makeUser(db);
    const account = await makeAccount(db, alice, 20_000n);
    const request = await createRequest(db, alice, { accountId: account.id, type: "WITHDRAWAL", amount: 5_000n });
    await reviewRequest(db, staff, request.id, { decision: "REJECT", note: "Signature mismatch" });
    assert.equal(await balanceOf(db, account.id), 20_000n);
    assert.equal((await db.transaction.findUniqueOrThrow({ where: { id: request.transactionId } })).status, "FAILED");
  });

  test("withdrawals cannot exceed the available balance, counting pending ones", async () => {
    const alice = await makeUser(db);
    const account = await makeAccount(db, alice, 10_000n);
    await createRequest(db, alice, { accountId: account.id, type: "WITHDRAWAL", amount: 8_000n });
    await expectCode(createRequest(db, alice, { accountId: account.id, type: "WITHDRAWAL", amount: 3_000n }), "INSUFFICIENT_FUNDS");
  });
});

describe("loan lifecycle", () => {
  test("apply -> forward -> approve -> disburse -> repay to completion", async () => {
    const admin = await makeUser(db, "ADMIN");
    const staff = await makeUser(db, "STAFF");
    const alice = await makeUser(db);
    // Starting savings cover the interest on top of the repaid principal.
    const savings = 20_000n;
    const account = await makeAccount(db, alice, savings);

    const loan = await applyForLoan(db, alice, {
      accountId: account.id,
      type: "PERSONAL",
      amount: 300_000n,
      termMonths: 3,
      monthlyIncome: 500_000n,
      employmentStatus: "EMPLOYED",
    });
    assert.equal(loan.status, "PENDING");

    await forwardLoan(db, staff, loan.id, "Income verified with payslips");
    await expectCode(decideLoan(db, staff, loan.id, { decision: "APPROVE" }), 403);
    await expectCode(disburseLoan(db, admin, loan.id), "INVALID_LOAN_STATE");

    const approved = await decideLoan(db, admin, loan.id, { decision: "APPROVE", interestRateBps: 1200 });
    assert.equal(approved.status, "APPROVED");
    await disburseLoan(db, admin, loan.id);
    assert.equal(await balanceOf(db, account.id), savings + 300_000n);

    const active = await getLoan(db, alice, loan.id);
    assert.equal(active.status, "ACTIVE");
    assert.equal(active.installments.length, 3);
    assert.equal(active.notes.length, 0, "customers never see internal notes");
    assert.equal((await getLoan(db, staff, loan.id)).notes.length, 1);

    for (let i = 0; i < 3; i++) await repayLoan(db, alice, loan.id, { accountId: account.id, pin: PIN });
    const done = await getLoan(db, alice, loan.id);
    assert.equal(done.status, "COMPLETED");
    assert.equal(done.outstanding, 0n);
    assert.equal(await balanceOf(db, account.id), savings + 300_000n - done.totalPayable!);
    await expectCode(repayLoan(db, alice, loan.id, { accountId: account.id, pin: PIN }), "INVALID_LOAN_STATE");
  });

  test("rejection requires an admin and records the reason", async () => {
    const admin = await makeUser(db, "ADMIN");
    const alice = await makeUser(db);
    const account = await makeAccount(db, alice, 0n);
    const loan = await applyForLoan(db, alice, {
      accountId: account.id, type: "AUTO", amount: 100_000n, termMonths: 12, monthlyIncome: 10_000n, employmentStatus: "STUDENT",
    });
    const rejected = await decideLoan(db, admin, loan.id, { decision: "REJECT", reason: "Income too low" });
    assert.equal(rejected.status, "REJECTED");
    assert.equal(rejected.rejectionReason, "Income too low");
  });
});

describe("authorization & data isolation", () => {
  test("customers only ever see their own transactions", async () => {
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const carol = await makeUser(db);
    const a = await makeAccount(db, alice, 50_000n);
    const b = await makeAccount(db, bob, 0n);
    await makeAccount(db, carol, 0n);
    const { transaction } = await transferFunds(db, alice, { fromAccountId: a.id, toAccountNumber: b.accountNumber, amount: 1_000n, pin: PIN });

    await expectCode(getTransaction(db, carol, transaction.id), 404);
    await expectCode(getTransaction(db, carol, transaction.reference), 404);
    assert.equal((await listTransactions(db, carol, { page: 1, pageSize: 20 })).total, 0);
    await expectCode(listTransactions(db, carol, { accountId: a.id, page: 1, pageSize: 20 }), 404);

    const forBob = await getTransaction(db, bob, transaction.id);
    assert.equal(forBob.direction, "IN");
    assert.ok(forBob.entries.every((e) => e.accountId === b.id), "receiver never sees the sender's balance");
  });

  test("staff cannot change admin-only settings or account limits", async () => {
    const staff = await makeUser(db, "STAFF");
    const alice = await makeUser(db);
    const account = await makeAccount(db, alice, 0n);
    await expectCode(updateSettings(db, staff, DEFAULT_SETTINGS), 403);
    await expectCode(updateAccount(db, staff, account.id, { status: "FROZEN" }), 403);
    await expectCode(updateAccount(db, alice, account.id, { dailyLimit: 1n }), 403);
  });

  test("admin can reverse a transfer, restoring both balances including the fee", async () => {
    await db.bankSettings.update({ where: { id: 1 }, data: { transferFee: 100n } });
    const admin = await makeUser(db, "ADMIN");
    const alice = await makeUser(db);
    const bob = await makeUser(db);
    const a = await makeAccount(db, alice, 10_000n);
    const b = await makeAccount(db, bob, 0n);
    const { transaction } = await transferFunds(db, alice, { fromAccountId: a.id, toAccountNumber: b.accountNumber, amount: 4_000n, pin: PIN });

    await reverseTransfer(db, admin, transaction.id, "Customer reported fraud");
    assert.equal(await balanceOf(db, a.id), 10_000n);
    assert.equal(await balanceOf(db, b.id), 0n);
    assert.equal((await db.transaction.findUniqueOrThrow({ where: { id: transaction.id } })).status, "REVERSED");
    assert.equal(await db.ledgerEntry.count({ where: { transactionId: transaction.id } }), 4, "history is preserved");
    await expectCode(reverseTransfer(db, admin, transaction.id, "again"), "NOT_REVERSIBLE");
  });
});
