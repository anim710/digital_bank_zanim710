import { baseApi, qs } from "@/store/api";
import type { Paged, Transaction, TransactionDetail, TransactionStatus, TransactionType } from "@/lib/types";

export type TransactionsQuery = {
  q?: string;
  type?: TransactionType | "";
  status?: TransactionStatus | "";
  from?: string;
  to?: string;
  flagged?: string;
  accountId?: string;
  customerId?: string;
  page?: number;
  pageSize?: number;
};

export type TransferBody = {
  fromAccountId: string;
  toAccountNumber: string;
  amount: string;
  description?: string;
  pin: string;
  otp?: { challengeId: string; code: string };
};

// Anything that moves money refreshes balances, dashboards and history.
const MONEY_TAGS = ["Transaction", "Account", "Dashboard", "Notification"] as const;

export const transactionsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getTransactions: build.query<Paged<Transaction>, TransactionsQuery>({
      query: (params) => `/transactions${qs(params)}`,
      providesTags: [{ type: "Transaction", id: "LIST" }],
    }),
    getTransaction: build.query<TransactionDetail, string>({
      query: (id) => `/transactions/${encodeURIComponent(id)}`,
      providesTags: (_r, _e, id) => [{ type: "Transaction", id }],
    }),
    transfer: build.mutation<Transaction, { body: TransferBody; idempotencyKey: string }>({
      query: ({ body, idempotencyKey }) => ({
        url: "/transfers",
        method: "POST",
        body,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
      invalidatesTags: [...MONEY_TAGS],
    }),
    flagTransaction: build.mutation<Transaction, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/transactions/${id}/flag`, method: "POST", body: { reason } }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Transaction", id }, { type: "Transaction", id: "LIST" }, "Dashboard"],
    }),
    clearFlag: build.mutation<Transaction, string>({
      query: (id) => ({ url: `/transactions/${id}/flag`, method: "DELETE" }),
      invalidatesTags: (_r, _e, id) => [{ type: "Transaction", id }, { type: "Transaction", id: "LIST" }, "Dashboard"],
    }),
    reverseTransaction: build.mutation<Transaction, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/transactions/${id}/reverse`, method: "POST", body: { reason } }),
      invalidatesTags: [...MONEY_TAGS],
    }),
    requestOtp: build.mutation<{ challengeId: string; expiresAt: string }, void>({
      query: () => ({ url: "/otp", method: "POST", body: { purpose: "TRANSFER" } }),
      invalidatesTags: ["Notification"],
    }),
  }),
});

export const {
  useGetTransactionsQuery,
  useGetTransactionQuery,
  useTransferMutation,
  useFlagTransactionMutation,
  useClearFlagMutation,
  useReverseTransactionMutation,
  useRequestOtpMutation,
} = transactionsApi;
