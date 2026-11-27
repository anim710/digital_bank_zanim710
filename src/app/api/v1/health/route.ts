import { getDb } from "@/server/db";
import { json, problem } from "@/server/http";

/** Liveness + readiness: reports whether the database is reachable. Unauthenticated, no data exposed. */
export async function GET() {
  try {
    await getDb().$queryRaw`SELECT 1`;
    return json({ status: "ok", database: "up" });
  } catch {
    return problem(503, "Service Unavailable", "Database is not reachable");
  }
}
