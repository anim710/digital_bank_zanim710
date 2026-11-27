import { baseApi, qs } from "@/store/api";
import type { EmploymentStatus, Loan, LoanDetail, LoanStatus, LoanType, Paged } from "@/lib/types";

export type LoanApplication = {
  accountId: string;
  type: LoanType;
  amount: string;
  termMonths: number;
  monthlyIncome: string;
  employmentStatus: EmploymentStatus;
  description?: string;
};

export type LoanDecision = { decision: "APPROVE"; interestRateBps?: number } | { decision: "REJECT"; reason: string };

const loanTags = (id: string) => [{ type: "Loan" as const, id }, { type: "Loan" as const, id: "LIST" }, "Dashboard" as const, "Notification" as const];

export const loansApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getLoans: build.query<Paged<Loan>, { status?: LoanStatus | ""; q?: string; page?: number; pageSize?: number }>({
      query: (params) => `/loans${qs(params)}`,
      providesTags: [{ type: "Loan", id: "LIST" }],
    }),
    getLoan: build.query<LoanDetail, string>({
      query: (id) => `/loans/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Loan", id }],
    }),
    applyForLoan: build.mutation<Loan, LoanApplication>({
      query: (body) => ({ url: "/loans", method: "POST", body }),
      invalidatesTags: [{ type: "Loan", id: "LIST" }, "Dashboard"],
    }),
    addLoanNote: build.mutation<unknown, { id: string; body: string }>({
      query: ({ id, body }) => ({ url: `/loans/${id}/notes`, method: "POST", body: { body } }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Loan", id }],
    }),
    forwardLoan: build.mutation<Loan, { id: string; note?: string }>({
      query: ({ id, note }) => ({ url: `/loans/${id}/forward`, method: "POST", body: { note } }),
      invalidatesTags: (_r, _e, { id }) => loanTags(id),
    }),
    decideLoan: build.mutation<Loan, { id: string; body: LoanDecision }>({
      query: ({ id, body }) => ({ url: `/loans/${id}/decision`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => loanTags(id),
    }),
    disburseLoan: build.mutation<Loan, string>({
      query: (id) => ({ url: `/loans/${id}/disburse`, method: "POST" }),
      invalidatesTags: (_r, _e, id) => [...loanTags(id), "Account", "Transaction"],
    }),
    repayLoan: build.mutation<unknown, { id: string; accountId: string; pin: string }>({
      query: ({ id, ...body }) => ({ url: `/loans/${id}/repay`, method: "POST", body }),
      invalidatesTags: (_r, _e, { id }) => [...loanTags(id), "Account", "Transaction"],
    }),
  }),
});

export const {
  useGetLoansQuery,
  useGetLoanQuery,
  useApplyForLoanMutation,
  useAddLoanNoteMutation,
  useForwardLoanMutation,
  useDecideLoanMutation,
  useDisburseLoanMutation,
  useRepayLoanMutation,
} = loansApi;
