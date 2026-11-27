import { baseApi, qs } from "@/store/api";
import type { BankRequest, Paged, RequestStatus, RequestType } from "@/lib/types";

export const requestsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getRequests: build.query<Paged<BankRequest>, { status?: RequestStatus | ""; type?: RequestType | ""; page?: number }>({
      query: (params) => `/requests${qs(params)}`,
      providesTags: [{ type: "Request", id: "LIST" }],
    }),
    createRequest: build.mutation<
      BankRequest,
      { body: { accountId: string; type: RequestType; amount: string; description?: string }; idempotencyKey: string }
    >({
      query: ({ body, idempotencyKey }) => ({
        url: "/requests",
        method: "POST",
        body,
        headers: { "Idempotency-Key": idempotencyKey },
      }),
      invalidatesTags: [{ type: "Request", id: "LIST" }, "Transaction", "Dashboard"],
    }),
    reviewRequest: build.mutation<BankRequest, { id: string; decision: "APPROVE" | "REJECT"; note?: string }>({
      query: ({ id, ...body }) => ({ url: `/requests/${id}/review`, method: "POST", body }),
      invalidatesTags: [{ type: "Request", id: "LIST" }, "Transaction", "Account", "Dashboard", "Notification"],
    }),
  }),
});

export const { useGetRequestsQuery, useCreateRequestMutation, useReviewRequestMutation } = requestsApi;
