/** A domain error that maps to an RFC 9457 problem response. `code` is a stable machine-readable reason. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    detail: string,
    readonly code?: string,
  ) {
    super(detail);
    this.name = "AppError";
  }
}

export const badRequest = (detail: string, code?: string) => new AppError(400, "Bad Request", detail, code);
export const unauthorized = (detail = "Authentication required") => new AppError(401, "Unauthorized", detail, "UNAUTHENTICATED");
export const forbidden = (detail = "You do not have permission to perform this action") =>
  new AppError(403, "Forbidden", detail, "FORBIDDEN");
export const notFound = (detail = "Resource not found") => new AppError(404, "Not Found", detail, "NOT_FOUND");
export const conflict = (detail: string, code?: string) => new AppError(409, "Conflict", detail, code);
/** Request is well-formed but violates a business rule (insufficient funds, limits, wrong PIN...). */
export const rejected = (detail: string, code: string) => new AppError(422, "Unprocessable Content", detail, code);
export const tooManyRequests = (detail: string) => new AppError(429, "Too Many Requests", detail, "RATE_LIMITED");
