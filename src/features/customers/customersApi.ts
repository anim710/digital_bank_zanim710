import { baseApi, qs } from "@/store/api";
import type { Account, AccountType, CustomerDetail, CustomerRow, KycStatus, Paged, UserStatus } from "@/lib/types";

export type RegisterCustomerBody = {
  name: string;
  email: string;
  phone: string;
  address: string;
  nationalId: string;
  dateOfBirth: string;
  password: string;
  initialAccountType?: AccountType;
};

export const customersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCustomers: build.query<Paged<CustomerRow>, { q?: string; status?: UserStatus | ""; kycStatus?: KycStatus | ""; page?: number }>({
      query: (params) => `/customers${qs(params)}`,
      providesTags: [{ type: "Customer", id: "LIST" }],
    }),
    getCustomer: build.query<CustomerDetail, string>({
      query: (id) => `/customers/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Customer", id }],
    }),
    registerCustomer: build.mutation<{ customer: { id: string }; account: Account | null }, RegisterCustomerBody>({
      query: (body) => ({ url: "/customers", method: "POST", body }),
      invalidatesTags: [{ type: "Customer", id: "LIST" }, "Account", "Dashboard"],
    }),
    setCustomerStatus: build.mutation<unknown, { id: string; status: UserStatus }>({
      query: ({ id, status }) => ({ url: `/customers/${id}`, method: "PATCH", body: { status } }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Customer", id }, { type: "Customer", id: "LIST" }],
    }),
    verifyCustomer: build.mutation<unknown, { id: string; decision: "VERIFIED" | "REJECTED" }>({
      query: ({ id, decision }) => ({ url: `/customers/${id}/verify`, method: "POST", body: { decision } }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Customer", id }, { type: "Customer", id: "LIST" }],
    }),
  }),
});

export const {
  useGetCustomersQuery,
  useGetCustomerQuery,
  useRegisterCustomerMutation,
  useSetCustomerStatusMutation,
  useVerifyCustomerMutation,
} = customersApi;
