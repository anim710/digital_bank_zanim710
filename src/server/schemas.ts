import "server-only";
import { z } from "zod";
import {
  AccountStatus,
  AccountType,
  EmploymentStatus,
  KycStatus,
  LoanStatus,
  LoanType,
  RequestStatus,
  RequestType,
  TransactionStatus,
  TransactionType,
  UserStatus,
} from "@/generated/prisma/enums";
import { isValidMoneyInput, parseMoney } from "@/lib/money";
import { paginationSchema } from "./http";
import { OTP_PURPOSES } from "./services/security";

// Amounts arrive as decimal strings ("125.50") and are converted to exact BigInt cents here.
const moneyOrZero = z
  .string()
  .trim()
  .refine(isValidMoneyInput, "Enter a valid amount with at most 2 decimal places")
  .transform(parseMoney);
const money = moneyOrZero.refine((v) => v > 0n, "Amount must be greater than zero");
const id = z.string().min(1).max(64);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);
const pin = z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits");
const reason = z.string().trim().min(3, "Please give a reason").max(500);
const isoDate = z.iso.date();

export const transferSchema = z.strictObject({
  fromAccountId: id,
  toAccountNumber: z.string().trim().regex(/^\d{10}$/, "Account numbers have 10 digits"),
  amount: money,
  description: text(140),
  pin,
  otp: z.strictObject({ challengeId: id, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") }).optional(),
});

export const requestSchema = z.strictObject({
  accountId: id,
  type: z.enum(RequestType),
  amount: money,
  description: text(200),
});

export const reviewSchema = z.strictObject({ decision: z.enum(["APPROVE", "REJECT"]), note: text(500) });

export const loanApplySchema = z.strictObject({
  accountId: id,
  type: z.enum(LoanType),
  amount: money.refine((v) => v >= 50_000n && v <= 100_000_000n, "Loan amount must be between $500 and $1,000,000"),
  termMonths: z.number().int().min(3, "Minimum term is 3 months").max(360, "Maximum term is 360 months"),
  monthlyIncome: moneyOrZero,
  employmentStatus: z.enum(EmploymentStatus),
  description: text(1000),
});

export const loanDecisionSchema = z.discriminatedUnion("decision", [
  z.strictObject({ decision: z.literal("APPROVE"), interestRateBps: z.number().int().min(0).max(5000).optional() }),
  z.strictObject({ decision: z.literal("REJECT"), reason }),
]);

export const repaySchema = z.strictObject({ accountId: id, pin });
export const noteSchema = z.strictObject({ body: z.string().trim().min(1).max(2000) });
export const forwardSchema = z.strictObject({ note: text(2000) });
export const reasonSchema = z.strictObject({ reason });

const password = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");

export const registerCustomerSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number"),
  address: z.string().trim().min(5).max(300),
  nationalId: z.string().trim().regex(/^[A-Za-z0-9-]{5,30}$/, "5-30 letters, digits or dashes"),
  dateOfBirth: isoDate.refine((d) => {
    const dob = new Date(`${d}T00:00:00Z`);
    const adult = new Date();
    adult.setUTCFullYear(adult.getUTCFullYear() - 18);
    return dob <= adult && dob.getUTCFullYear() >= 1900;
  }, "Customer must be at least 18 years old"),
  password,
  initialAccountType: z.enum(AccountType).optional(),
});

export const openAccountSchema = z.strictObject({ ownerId: id, type: z.enum(AccountType), nickname: text(40) });

export const updateAccountSchema = z
  .strictObject({
    nickname: z.string().trim().max(40).nullable().optional(),
    type: z.enum(AccountType).optional(),
    status: z.enum(AccountStatus).optional(),
    dailyLimit: money.nullable().optional(),
    singleTxnLimit: money.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const customerStatusSchema = z.strictObject({ status: z.enum(UserStatus) });
export const verifySchema = z.strictObject({ decision: z.enum(["VERIFIED", "REJECTED"]) });

export const settingsSchema = z
  .strictObject({
    dailyTransferLimit: money,
    maxSingleTransaction: money,
    minimumBalance: moneyOrZero,
    transferFee: moneyOrZero,
    otpThreshold: money,
    largeTxnThreshold: money,
  })
  .refine((s) => s.maxSingleTransaction <= s.dailyTransferLimit, {
    message: "Single transaction limit cannot exceed the daily limit",
    path: ["maxSingleTransaction"],
  });

export const pinSchema = z
  .strictObject({ password: z.string().min(1).max(128), pin, confirmPin: z.string() })
  .refine((v) => v.pin === v.confirmPin, { message: "PINs do not match", path: ["confirmPin"] });

export const otpSchema = z.strictObject({ purpose: z.enum(OTP_PURPOSES) });
export const markReadSchema = z.union([
  z.strictObject({ all: z.literal(true) }),
  z.strictObject({ ids: z.array(id).min(1).max(100) }),
]);

// Query strings: unknown params are ignored (not rejected) so cache-busting params don't break requests.
const flag = z.enum(["true", "false"]).transform((v) => v === "true");

export const listTransactionsQuery = z.object({
  ...paginationSchema,
  q: z.string().trim().max(40).optional(),
  type: z.enum(TransactionType).optional(),
  status: z.enum(TransactionStatus).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  accountId: id.optional(),
  customerId: id.optional(),
  flagged: flag.optional(),
});

export const listRequestsQuery = z.object({
  ...paginationSchema,
  status: z.enum(RequestStatus).optional(),
  type: z.enum(RequestType).optional(),
});

export const listLoansQuery = z.object({
  ...paginationSchema,
  status: z.enum(LoanStatus).optional(),
  q: z.string().trim().max(60).optional(),
});

export const listAccountsQuery = z.object({
  ...paginationSchema,
  q: z.string().trim().max(60).optional(),
  type: z.enum(AccountType).optional(),
  status: z.enum(AccountStatus).optional(),
  ownerId: id.optional(),
});

export const listCustomersQuery = z.object({
  ...paginationSchema,
  q: z.string().trim().max(60).optional(),
  status: z.enum(UserStatus).optional(),
  kycStatus: z.enum(KycStatus).optional(),
});

export const statementQuery = z.object({
  format: z.enum(["csv", "pdf"]).default("pdf"),
  from: isoDate,
  to: isoDate,
});

export const dashboardQuery = z.object({ accountId: id.optional() });
export const lookupQuery = z.object({ accountNumber: z.string().regex(/^\d{10}$/, "Account numbers have 10 digits") });
export const pageQuery = z.object(paginationSchema);
