import { getDb } from "@/server/db";
import { idempotencyKey, json, readJson, route } from "@/server/http";
import { getActor } from "@/server/session";
import { transferSchema } from "@/server/schemas";
import { transferFunds } from "@/server/services/transfers";

/** Idempotent when the client sends an `Idempotency-Key` header: a retry returns the original result (200). */
export const POST = route(async (req) => {
  const actor = await getActor();
  const key = idempotencyKey(req);
  const body = await readJson(req, transferSchema);
  const { transaction, replayed } = await transferFunds(getDb(), actor, body, key);
  return json(transaction, replayed ? 200 : 201, replayed ? { "idempotent-replayed": "true" } : undefined);
});
