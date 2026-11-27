import { baseApi, qs } from "@/store/api";
import type { BankOverview, CustomerOverview } from "@/lib/types";

export const dashboardApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCustomerOverview: build.query<CustomerOverview, string | "all">({
      query: (accountId) => `/dashboard/customer${qs({ accountId: accountId === "all" ? undefined : accountId })}`,
      providesTags: ["Dashboard", "Account"],
    }),
    getBankOverview: build.query<BankOverview, void>({
      query: () => "/dashboard/bank",
      providesTags: ["Dashboard"],
    }),
  }),
});

export const { useGetCustomerOverviewQuery, useGetBankOverviewQuery } = dashboardApi;
