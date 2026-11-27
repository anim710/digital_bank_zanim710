import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";

/** RFC 9457 problem document returned by every API error. */
export type Problem = {
  title: string;
  status: number;
  detail: string;
  code?: string;
  errors?: Record<string, string[] | undefined>;
  requestId?: string;
};

function isProblem(data: unknown): data is Problem {
  return typeof data === "object" && data !== null && "detail" in data && "status" in data;
}

export function problemOf(error: unknown): Problem | undefined {
  const e = error as FetchBaseQueryError | SerializedError | undefined;
  if (e && "status" in e && isProblem(e.data)) return e.data;
  return undefined;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  const problem = problemOf(error);
  if (problem) return problem.detail;
  const e = error as FetchBaseQueryError | SerializedError | undefined;
  if (e && "status" in e && e.status === "FETCH_ERROR") return "Network error. Check your connection and try again.";
  if (e && "message" in e && e.message) return e.message;
  return fallback;
}

export function fieldErrors(error: unknown): Record<string, string> {
  const errors = problemOf(error)?.errors ?? {};
  return Object.fromEntries(
    Object.entries(errors)
      .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].length > 0)
      .map(([key, messages]) => [key, messages[0]]),
  );
}
