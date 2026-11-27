import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { sessionExpired } from "@/features/auth/authSlice";

const rawBaseQuery = fetchBaseQuery({ baseUrl: "/api/v1", credentials: "same-origin" });

/** Every request goes through here: a 401 anywhere marks the session expired so the shell can send the user to login. */
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401) api.dispatch(sessionExpired());
  return result;
};

/** Single RTK Query API; each feature injects its own endpoints (see src/features/x/xApi.ts). */
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Account", "Transaction", "Request", "Loan", "Customer", "Dashboard", "Notification", "Settings", "Profile"],
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: () => ({}),
});

/** Builds a query string, dropping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** Fresh key per submission attempt; the server returns the original result if the same key is replayed. */
export const newIdempotencyKey = () => crypto.randomUUID();
