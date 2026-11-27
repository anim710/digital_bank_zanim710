// Client-side shapes of the JSON the API returns. Money is integer cents; dates are ISO strings.
import type {
  AccountStatus,
  AccountType,
  EmploymentStatus,
  InstallmentStatus,
  KycStatus,
  LoanStatus,
  LoanType,
  RequestStatus,
  RequestType,
  Role,
  TransactionStatus,
  TransactionType,
  UserStatus,
} from "@/generated/prisma/enums";

export type {
  AccountStatus,
  AccountType,
  EmploymentStatus,
  KycStatus,
  LoanStatus,
  LoanType,
  RequestStatus,
  RequestType,
  Role,
  TransactionStatus,
  TransactionType,
  UserStatus,
};

export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number; totalPages: number };

export type SessionUser = { id: string; name: string; email: string; role: Role };

export type Profile = SessionUser & {
  phone: string | null;
  address: string | null;
  kycStatus: KycStatus;
  createdAt: string;
  hasPin: boolean;
};

type OwnerSummary = { id: string; name: string; email: string; status: UserStatus; kycStatus: KycStatus };

export type Account = {
  id: string;
  accountNumber: string;
  type: AccountType;
  status: AccountStatus;
  balance: number;
  currency: string;
  nickname: string | null;
  dailyLimit: number | null;
  singleTxnLimit: number | null;
  ownerId: string;
  createdAt: string;
  owner?: OwnerSummary;
};

type Party = { id: string; accountNumber: string; ownerId: string; owner: { name: string } } | null;

export type Direction = "IN" | "OUT" | "INTERNAL" | null;

export type Transaction = {
  id: string;
  reference: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  fee: number;
  description: string | null;
  senderAccountId: string | null;
  receiverAccountId: string | null;
  sender: Party;
  receiver: Party;
  flagged: boolean;
  flagReason: string | null;
  createdAt: string;
  completedAt: string | null;
  reversedAt: string | null;
  direction: Direction;
};

export type LedgerEntry = {
  id: string;
  accountId: string;
  direction: "DEBIT" | "CREDIT";
  amount: number;
  balanceAfter: number;
  createdAt: string;
};

export type TransactionDetail = Transaction & {
  entries: LedgerEntry[];
  request: { id: string; status: RequestStatus; reviewNote: string | null; reviewedAt: string | null } | null;
  loan: { id: string; reference: string } | null;
};

export type BankRequest = {
  id: string;
  type: RequestType;
  status: RequestStatus;
  amount: number;
  description: string | null;
  accountId: string;
  requestedById: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  transactionId: string;
  createdAt: string;
  account: { accountNumber: string; type: AccountType; owner: { id: string; name: string } };
  transaction: { reference: string };
};

export type Installment = {
  id: string;
  number: number;
  dueDate: string;
  principal: number;
  interest: number;
  amount: number;
  status: InstallmentStatus;
  paidAt: string | null;
};

export type Loan = {
  id: string;
  reference: string;
  borrowerId: string;
  accountId: string;
  type: LoanType;
  status: LoanStatus;
  principal: number;
  termMonths: number;
  monthlyIncome: number;
  employmentStatus: EmploymentStatus;
  description: string | null;
  interestRateBps: number | null;
  monthlyPayment: number | null;
  totalPayable: number | null;
  outstanding: number;
  rejectionReason: string | null;
  forwardedAt: string | null;
  decidedAt: string | null;
  disbursedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  borrower?: { id: string; name: string; email: string };
  account?: { accountNumber: string };
};

export type LoanDetail = Loan & {
  borrower: { id: string; name: string; email: string; phone: string | null; kycStatus: KycStatus; createdAt: string };
  account: { id: string; accountNumber: string; type: AccountType; balance: number };
  installments: Installment[];
  transactions: { id: string; reference: string; type: TransactionType; amount: number; status: TransactionStatus; createdAt: string }[];
  notes: { id: string; body: string; authorName: string; createdAt: string }[];
  summary: { paidInstallments: number; totalPaid: number; nextInstallment: Installment | null; debtToIncomeBps: number | null };
};

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  kycStatus: KycStatus;
  createdAt: string;
  accountCount: number;
  totalBalance: number;
};

export type CustomerDetail = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  nationalId: string | null;
  dateOfBirth: string | null;
  status: UserStatus;
  kycStatus: KycStatus;
  verifiedAt: string | null;
  createdAt: string;
  accounts: Account[];
  loans: Pick<Loan, "id" | "reference" | "type" | "status" | "principal" | "outstanding" | "createdAt">[];
  verifiedBy: { name: string } | null;
  createdBy: { name: string } | null;
};

export type Settings = {
  dailyTransferLimit: number;
  maxSingleTransaction: number;
  minimumBalance: number;
  transferFee: number;
  otpThreshold: number;
  largeTxnThreshold: number;
  updatedAt: string;
};

export type Notification = {
  id: string;
  title: string;
  body: string;
  kind: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

export type BankOverview = {
  totals: {
    customers: number;
    accounts: number;
    balance: number;
    deposits: number;
    depositCount: number;
    withdrawals: number;
    withdrawalCount: number;
    transactions: number;
    pendingLoans: number;
    pendingRequests: number;
    flagged: number;
  };
  monthly: { month: string; volume: number; transactions: number; deposits: number; withdrawals: number; transfers: number; newAccounts: number }[];
  accountDistribution: { type: AccountType; count: number; balance: number }[];
  loanStatuses: { status: LoanStatus; count: number }[];
};

export type CustomerOverview = {
  accounts: Account[];
  totals: { balance: number; deposits: number; withdrawals: number; activeLoans: number; loanOutstanding: number };
  recent: Transaction[];
  loans: (Loan & { nextInstallment: Installment | null })[];
  monthly: { month: string; spending: number; deposits: number }[];
  distribution: { type: TransactionType; count: number; total: number }[];
};

export type RecipientLookup = {
  accountNumber: string;
  type: AccountType;
  canReceive: boolean;
  holderName: string;
  ownAccount: boolean;
};
