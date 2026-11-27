import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { AppError, badRequest } from "./errors";
import { log } from "./log";

// BigInt (money) is serialised as a JSON number of minor units; safe up to 2^53 cents.
function replacer(_key: string, value: unknown) {
  return typeof value === "bigint" ? Number(value) : value;
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(data, replacer), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });
}

type ProblemExtras = { code?: string; errors?: Record<string, string[] | undefined>; requestId?: string };

export function problem(status: number, title: string, detail: string, extras: ProblemExtras = {}): Response {
  return new Response(JSON.stringify({ type: "about:blank", title, status, detail, ...extras }), {
    status,
    headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
  });
}

export function toProblem(error: unknown, requestId: string): Response {
  if (error instanceof AppError) {
    return problem(error.status, error.title, error.message, { code: error.code, requestId });
  }
  if (error instanceof z.ZodError) {
    const { fieldErrors, formErrors } = z.flattenError(error);
    const detail = formErrors[0] ?? "One or more fields are invalid";
    return problem(422, "Validation Failed", detail, { code: "VALIDATION", errors: fieldErrors, requestId });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return problem(409, "Conflict", "A record with these details already exists", { code: "DUPLICATE", requestId });
  }
  log.error("unhandled_error", {
    requestId,
    error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : String(error),
  });
  return problem(500, "Internal Server Error", "Something went wrong. Please try again.", { requestId });
}

/** Wraps a route handler: correlation id, structured access log, uniform problem+json errors. */
export function route<Ctx>(handler: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
    const started = Date.now();
    let response: Response;
    try {
      response = await handler(req, ctx);
    } catch (error) {
      response = toProblem(error, requestId);
    }
    response.headers.set("x-request-id", requestId);
    log.info("request", {
      requestId,
      method: req.method,
      path: new URL(req.url).pathname,
      status: response.status,
      ms: Date.now() - started,
    });
    return response;
  };
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    throw badRequest("Content-Type must be application/json", "UNSUPPORTED_MEDIA");
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Malformed JSON body", "MALFORMED_JSON");
  }
  return schema.parse(body);
}

export function readQuery<S extends z.ZodType>(req: Request, schema: S): z.infer<S> {
  const params = new URL(req.url).searchParams;
  const raw: Record<string, string> = {};
  params.forEach((value, key) => {
    if (value !== "") raw[key] = value;
  });
  return schema.parse(raw);
}

export const paginationSchema = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export function paged<T>(items: T[], total: number, page: number, pageSize: number) {
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export type IdContext = { params: Promise<{ id: string }> };

export function fileResponse(body: Uint8Array | string, filename: string, contentType: string): Response {
  return new Response(typeof body === "string" ? body : new Blob([new Uint8Array(body)]), {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "cache-control": "no-store",
    },
  });
}

export function idempotencyKey(req: Request): string | undefined {
  const key = req.headers.get("idempotency-key")?.trim();
  if (!key) return undefined;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(key)) throw badRequest("Idempotency-Key must be 8-64 alphanumeric characters", "BAD_IDEMPOTENCY_KEY");
  return key;
}
