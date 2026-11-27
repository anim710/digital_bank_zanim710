import { baseApi, qs } from "@/store/api";
import type { Account, AccountStatus, AccountType, Paged, RecipientLookup } from "@/lib/types";

export type AccountsQuery = { q?: string; type?: AccountType; status?: AccountStatus; ownerId?: string; page?: number; pageSize?: number };
export type UpdateAccountBody = {
  nickname?: string | null;
  type?: AccountType;
  status?: AccountStatus;
  dailyLimit?: string | null;
  singleTxnLimit?: string | null;
};

export const accountsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAccounts: build.query<Paged<Account>, AccountsQuery>({
      query: (params) => `/accounts${qs(params)}`,
      providesTags: (result) => [
        { type: "Account", id: "LIST" },
        ...(result?.items.map((a) => ({ type: "Account" as const, id: a.id })) ?? []),
      ],
    }),
    getAccount: build.query<Account, string>({
      query: (id) => `/accounts/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Account", id }],
    }),
    openAccount: build.mutation<Account, { ownerId: string; type: AccountType; nickname?: string }>({
      query: (body) => ({ url: "/accounts", method: "POST", body }),
      invalidatesTags: [{ type: "Account", id: "LIST" }, "Customer", "Dashboard"],
    }),
    updateAccount: build.mutation<Account, { id: string; body: UpdateAccountBody }>({
      query: ({ id, body }) => ({ url: `/accounts/${id}`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Account", id }, { type: "Account", id: "LIST" }, "Customer", "Dashboard"],
    }),
    lookupRecipient: build.query<RecipientLookup, string>({
      query: (accountNumber) => `/accounts/lookup${qs({ accountNumber })}`,
    }),
  }),
});

export const {
  useGetAccountsQuery,
  useGetAccountQuery,
  useOpenAccountMutation,
  useUpdateAccountMutation,
  useLazyLookupRecipientQuery,
} = accountsApi;
