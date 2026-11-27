import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

// Secrets are omitted from every query by default; code that needs them opts in with `omit: { pinHash: false }`.
const SECRET_OMIT = { user: { passwordHash: true, pinHash: true } } as const;

export function createDb(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }), omit: SECRET_OMIT });
}

export type Db = ReturnType<typeof createDb>;
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { db?: Db };

/** Lazily-created singleton (survives dev hot reloads). */
export function getDb(): Db {
  globalForDb.db ??= createDb(env().DATABASE_URL);
  return globalForDb.db;
}
