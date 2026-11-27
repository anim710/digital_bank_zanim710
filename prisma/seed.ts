/**
 * Demo data: fictitious users and ~12 months of history. Every event is replayed in time order against
 * in-memory balances, so each account's balance always equals its ledger. Refuses to touch a database
 * that already has users unless SEED_RESET=true (which wipes it first).
 *
 * Run: npm run db:seed
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createDb } from "../src/server/db";
import { buildSchedule } from "../src/server/services/rules";
import { DEFAULT_SETTINGS } from "../src/server/services/settings";
import { loanReference, newAccountNumber, transactionReference } from "../src/server/ids";
import type { AccountType, Prisma } from "../src/generated/prisma/client";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = createDb(url);

// Deterministic PRNG so every seed run produces the same demo story.
let state = 20261127;
function rand() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const dollars = (min: number, max: number) => BigInt(int(min * 100, max * 100));
const pick = <T,>(items: T[]) => items[int(0, items.length - 1)];
const DAY = 86_400_000;
const NOW = Date.now();
const ago = (days: number, hour = int(8, 19)) => {
  const d = new Date(NOW - days * DAY);
  d.setUTCHours(hour, int(0, 59), int(0, 59), 0);
  return d;
};

type Acc = { id: string; ownerId: string; accountNumber: string; type: AccountType };
type Event = { at: Date; apply: () => void };

const transactions: Prisma.TransactionCreateManyInput[] = [];
const entries: Prisma.LedgerEntryCreateManyInput[] = [];
const requests: Prisma.DepositWithdrawalRequestCreateManyInput[] = [];
const balances = new Map<string, bigint>();
const events: Event[] = [];

function post(txnId: string, acc: string, direction: "DEBIT" | "CREDIT", amount: bigint, at: Date) {
  const next = (balances.get(acc) ?? 0n) + (direction === "CREDIT" ? amount : -amount);
  balances.set(acc, next);
  entries.push({ id: randomUUID(), transactionId: txnId, accountId: acc, direction, amount, balanceAfter: next, createdAt: at });
}

async function main() {
  const existing = await db.user.count();
  if (existing > 0 && process.env.SEED_RESET !== "true") {
    console.log("Database already contains users. Re-run with SEED_RESET=true to wipe it and reseed.");
    return;
  }
  if (existing > 0) {
    await db.$executeRawUnsafe(`TRUNCATE "LedgerEntry", "DepositWithdrawalRequest", "LoanInstallment", "LoanNote", "Transaction",
      "Loan", "Notification", "OtpChallenge", "Account", "BankSettings", "User" CASCADE`);
  }
  await db.bankSettings.create({ data: { id: 1, ...DEFAULT_SETTINGS } });

  const [adminHash, staffHash, customerHash, pinHash] = await Promise.all([
    bcrypt.hash("Admin@12345", 12),
    bcrypt.hash("Staff@12345", 12),
    bcrypt.hash("Customer@123", 12),
    bcrypt.hash("1234", 12),
  ]);

  const admin = await db.user.create({ data: { name: "Ava Mitchell", email: "admin@corvane.test", passwordHash: adminHash, role: "ADMIN", kycStatus: "VERIFIED", createdAt: ago(420) } });
  const staff = await db.user.create({ data: { name: "Samuel Ortiz", email: "staff@corvane.test", passwordHash: staffHash, role: "STAFF", kycStatus: "VERIFIED", phone: "+1 555 010 1001", createdAt: ago(410) } });
  await db.user.create({ data: { name: "Priya Nair", email: "priya.staff@corvane.test", passwordHash: staffHash, role: "STAFF", kycStatus: "VERIFIED", createdAt: ago(300) } });

  const customer = (name: string, email: string, extra: Partial<Prisma.UserUncheckedCreateInput> = {}) =>
    db.user.create({
      data: {
        name,
        email,
        passwordHash: customerHash,
        pinHash,
        role: "CUSTOMER",
        kycStatus: "VERIFIED",
        verifiedById: staff.id,
        verifiedAt: ago(390),
        createdById: staff.id,
        phone: `+1 555 01${int(10, 99)} ${int(1000, 9999)}`,
        address: `${int(10, 999)} ${pick(["Harbor", "Maple", "Juniper", "Riverside", "Cedar"])} Street, Springfield`,
        nationalId: `ID-${int(100000, 999999)}`,
        dateOfBirth: new Date(Date.UTC(int(1965, 2000), int(0, 11), int(1, 28))),
        createdAt: ago(395),
        ...extra,
      },
    });

  const alice = await customer("Alice Morgan", "alice@corvane.test");
  const bob = await customer("Bob Chen", "bob@corvane.test");
  const carol = await customer("Carol Diaz", "carol@corvane.test");
  const daniel = await customer("Daniel Okafor", "daniel@corvane.test");
  const emma = await customer("Emma Fischer", "emma@corvane.test", { kycStatus: "PENDING", verifiedById: null, verifiedAt: null, pinHash: null, createdAt: ago(3) });
  const frank = await customer("Frank Novak", "frank@corvane.test", { status: "BLOCKED", createdAt: ago(200) });

  const open = async (ownerId: string, type: AccountType, createdDaysAgo: number, nickname?: string): Promise<Acc> => {
    const a = await db.account.create({
      data: { ownerId, type, nickname, accountNumber: newAccountNumber(), createdById: staff.id, createdAt: ago(createdDaysAgo) },
    });
    balances.set(a.id, 0n);
    return { id: a.id, ownerId, accountNumber: a.accountNumber, type };
  };

  const aliceSav = await open(alice.id, "SAVINGS", 380, "Rainy day fund");
  const aliceCur = await open(alice.id, "CURRENT", 380, "Everyday");
  const bobBiz = await open(bob.id, "BUSINESS", 370, "Chen Design Studio");
  const bobSav = await open(bob.id, "SAVINGS", 360);
  const carolSav = await open(carol.id, "SAVINGS", 365);
  const danielCur = await open(daniel.id, "CURRENT", 350);
  const emmaSav = await open(emma.id, "SAVINGS", 2);
  const frankSav = await open(frank.id, "SAVINGS", 190);

  const payees = [aliceCur, bobBiz, carolSav, danielCur];

  const cash = (type: "DEPOSIT" | "WITHDRAWAL", acc: Acc, amount: bigint, at: Date, description: string) => {
    events.push({
      at,
      apply: () => {
        if (type === "WITHDRAWAL" && (balances.get(acc.id) ?? 0n) - amount < DEFAULT_SETTINGS.minimumBalance) return;
        const id = randomUUID();
        transactions.push({
          id,
          reference: transactionReference(at),
          type,
          status: "COMPLETED",
          amount,
          description,
          senderAccountId: type === "WITHDRAWAL" ? acc.id : null,
          receiverAccountId: type === "DEPOSIT" ? acc.id : null,
          initiatedById: acc.ownerId,
          createdAt: at,
          completedAt: new Date(at.getTime() + 3 * 3_600_000),
        });
        requests.push({ type, status: "APPROVED", amount, description, accountId: acc.id, requestedById: acc.ownerId, reviewedById: staff.id, reviewedAt: new Date(at.getTime() + 3 * 3_600_000), transactionId: id, createdAt: at });
        post(id, acc.id, type === "DEPOSIT" ? "CREDIT" : "DEBIT", amount, at);
      },
    });
  };

  const transfer = (from: Acc, to: Acc, amount: bigint, at: Date, description: string, flagReason?: string) => {
    events.push({
      at,
      apply: () => {
        const fee = from.ownerId === to.ownerId ? 0n : DEFAULT_SETTINGS.transferFee;
        if ((balances.get(from.id) ?? 0n) - amount - fee < DEFAULT_SETTINGS.minimumBalance) return;
        const id = randomUUID();
        transactions.push({
          id,
          reference: transactionReference(at),
          type: "TRANSFER",
          status: "COMPLETED",
          amount,
          fee,
          description,
          senderAccountId: from.id,
          receiverAccountId: to.id,
          initiatedById: from.ownerId,
          createdAt: at,
          completedAt: at,
          flagged: Boolean(flagReason),
          flagReason: flagReason ?? null,
          flaggedAt: flagReason ? at : null,
        });
        post(id, from.id, "DEBIT", amount + fee, at);
        post(id, to.id, "CREDIT", amount, at);
      },
    });
  };

  // Twelve months of salaries, spending and transfers.
  for (let month = 11; month >= 0; month--) {
    const base = month * 30;
    const day = () => base + int(month === 0 ? 1 : 0, 27);
    cash("DEPOSIT", aliceCur, dollars(4200, 5200), ago(base + 27, 9), "Salary - Northwind Logistics");
    cash("DEPOSIT", bobBiz, dollars(9000, 15000), ago(base + 25, 10), "Client invoices");
    cash("DEPOSIT", carolSav, dollars(3000, 3800), ago(base + 26, 9), "Salary - City Hospital");
    cash("DEPOSIT", danielCur, dollars(2500, 3200), ago(base + 27, 11), "Salary - Brightline Retail");
    for (const acc of [aliceCur, bobBiz, carolSav, danielCur]) {
      for (let i = 0; i < int(1, 2); i++) cash("WITHDRAWAL", acc, dollars(80, 600), ago(day()), pick(["ATM cash", "Branch withdrawal", "Cash for travel"]));
    }
    transfer(aliceCur, aliceSav, dollars(400, 900), ago(base + 24), "Monthly savings");
    transfer(bobBiz, bobSav, dollars(1500, 3000), ago(base + 22), "Owner drawings");
    for (let i = 0; i < int(3, 6); i++) {
      const from = pick(payees);
      const to = pick(payees.filter((p) => p.ownerId !== from.ownerId));
      transfer(from, to, dollars(25, 650), ago(day()), pick(["Dinner split", "Rent share", "Invoice #" + int(100, 999), "Concert tickets", "Furniture", "Birthday gift"]));
    }
  }
  transfer(bobBiz, danielCur, 620_000n, ago(10, 14), "Equipment purchase", "Large transaction (at or above $5,000.00)");
  cash("DEPOSIT", frankSav, 45_000n, ago(150), "Initial deposit");

  // Alice's active personal loan: disbursed 4 months ago, 3 instalments paid.
  const loanStart = ago(122, 10);
  const schedule = buildSchedule(800_000n, 1199, 12, loanStart);
  const totalPayable = schedule.reduce((s, i) => s + i.amount, 0n);
  const aliceLoan = await db.loan.create({
    data: {
      reference: loanReference(),
      borrowerId: alice.id,
      accountId: aliceCur.id,
      type: "PERSONAL",
      status: "ACTIVE",
      principal: 800_000n,
      termMonths: 12,
      monthlyIncome: 480_000n,
      employmentStatus: "EMPLOYED",
      description: "Kitchen renovation",
      interestRateBps: 1199,
      monthlyPayment: schedule[0].amount,
      totalPayable,
      outstanding: totalPayable - schedule.slice(0, 3).reduce((s, i) => s + i.amount, 0n),
      forwardedById: staff.id,
      forwardedAt: ago(126),
      decidedById: admin.id,
      decidedAt: ago(123),
      disbursedAt: loanStart,
      createdAt: ago(130),
    },
  });
  const paidInstallmentTxn = new Map<number, string>();
  events.push({
    at: loanStart,
    apply: () => {
      const id = randomUUID();
      transactions.push({ id, reference: transactionReference(loanStart), type: "LOAN_DISBURSEMENT", status: "COMPLETED", amount: 800_000n, description: `Disbursement of loan ${aliceLoan.reference}`, receiverAccountId: aliceCur.id, initiatedById: admin.id, loanId: aliceLoan.id, createdAt: loanStart, completedAt: loanStart });
      post(id, aliceCur.id, "CREDIT", 800_000n, loanStart);
    },
  });
  for (const inst of schedule.slice(0, 3)) {
    const at = new Date(inst.dueDate.getTime() - 2 * DAY + 10 * 3_600_000);
    events.push({
      at,
      apply: () => {
        const id = randomUUID();
        transactions.push({ id, reference: transactionReference(at), type: "LOAN_REPAYMENT", status: "COMPLETED", amount: inst.amount, description: `Instalment ${inst.number}/12 of loan ${aliceLoan.reference}`, senderAccountId: aliceCur.id, initiatedById: alice.id, loanId: aliceLoan.id, createdAt: at, completedAt: at });
        post(id, aliceCur.id, "DEBIT", inst.amount, at);
        paidInstallmentTxn.set(inst.number, id);
      },
    });
  }

  // Replay history in chronological order so every balanceAfter is consistent.
  events.sort((a, b) => a.at.getTime() - b.at.getTime()).forEach((e) => e.apply());
  if ([...balances.values()].some((b) => b < 0n)) throw new Error("Seed produced a negative balance");

  // Pending and rejected requests (no ledger impact).
  const pending = (type: "DEPOSIT" | "WITHDRAWAL", acc: Acc, amount: bigint, at: Date, description: string, rejected?: string) => {
    const id = randomUUID();
    transactions.push({ id, reference: transactionReference(at), type, status: rejected ? "FAILED" : "PENDING", amount, description, senderAccountId: type === "WITHDRAWAL" ? acc.id : null, receiverAccountId: type === "DEPOSIT" ? acc.id : null, initiatedById: acc.ownerId, createdAt: at });
    requests.push({ type, status: rejected ? "REJECTED" : "PENDING", amount, description, accountId: acc.id, requestedById: acc.ownerId, transactionId: id, createdAt: at, ...(rejected ? { reviewedById: staff.id, reviewedAt: new Date(at.getTime() + DAY), reviewNote: rejected } : {}) });
  };
  pending("DEPOSIT", emmaSav, 150_000n, ago(1), "Opening deposit");
  pending("WITHDRAWAL", aliceCur, 30_000n, ago(0, 8), "Cash for weekend trip");
  pending("DEPOSIT", danielCur, 75_000n, ago(0, 7), "Cheque deposit");
  pending("WITHDRAWAL", carolSav, 250_000n, ago(32), "Car down payment", "Signature on the slip did not match our records.");

  await db.transaction.createMany({ data: transactions });
  await db.ledgerEntry.createMany({ data: entries });
  await db.depositWithdrawalRequest.createMany({ data: requests });
  for (const [id, balance] of balances) await db.account.update({ where: { id }, data: { balance } });

  await db.loanInstallment.createMany({
    data: schedule.map((i) => ({
      ...i,
      loanId: aliceLoan.id,
      status: i.number <= 3 ? ("PAID" as const) : ("DUE" as const),
      paidAt: i.number <= 3 ? new Date(i.dueDate.getTime() - 2 * DAY) : null,
      transactionId: paidInstallmentTxn.get(i.number) ?? null,
    })),
  });

  // Loan applications in every review state.
  await db.loan.create({ data: { reference: loanReference(), borrowerId: bob.id, accountId: bobBiz.id, type: "BUSINESS", principal: 2_500_000n, termMonths: 36, monthlyIncome: 1_200_000n, employmentStatus: "SELF_EMPLOYED", description: "New studio fit-out and equipment", createdAt: ago(2) } });
  const carolLoan = await db.loan.create({ data: { reference: loanReference(), borrowerId: carol.id, accountId: carolSav.id, type: "AUTO", status: "UNDER_REVIEW", principal: 1_200_000n, termMonths: 48, monthlyIncome: 340_000n, employmentStatus: "EMPLOYED", description: "Used hybrid car", forwardedById: staff.id, forwardedAt: ago(1), createdAt: ago(5) } });
  await db.loanNote.create({ data: { loanId: carolLoan.id, authorId: staff.id, body: "Payslips for the last 3 months verified. Employment confirmed with City Hospital HR.", createdAt: ago(1) } });
  await db.loan.create({ data: { reference: loanReference(), borrowerId: daniel.id, accountId: danielCur.id, type: "PERSONAL", status: "REJECTED", principal: 1_500_000n, termMonths: 24, monthlyIncome: 280_000n, employmentStatus: "EMPLOYED", description: "Debt consolidation", decidedById: admin.id, decidedAt: ago(55), rejectionReason: "Requested amount is too high relative to monthly income.", createdAt: ago(60) } });

  await db.notification.createMany({
    data: [
      { userId: alice.id, title: "Loan disbursed", body: `$8,000.00 from loan ${aliceLoan.reference} was credited to account ${aliceCur.accountNumber}.`, kind: "MONEY_IN", link: `/customer/loans/${aliceLoan.id}`, read: true, createdAt: loanStart },
      { userId: alice.id, title: "Welcome to Corvane online banking", body: "Your transaction PIN is set. You can now send money securely.", kind: "SECURITY", createdAt: ago(1) },
      { userId: admin.id, title: "Suspicious transfer flagged", body: "A $6,200.00 business transfer exceeded the large-transaction threshold.", kind: "REVIEW", link: "/admin/transactions?flagged=true", createdAt: ago(10) },
      { userId: staff.id, title: "New deposit request", body: "Emma Fischer requested a $1,500.00 opening deposit.", kind: "REVIEW", link: "/staff/requests", createdAt: ago(1) },
    ],
  });

  console.log(
    `Seeded ${await db.user.count()} users, ${await db.account.count()} accounts, ${transactions.length} transactions, ${entries.length} ledger entries.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
