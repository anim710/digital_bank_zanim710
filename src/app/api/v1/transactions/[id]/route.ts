import { getDb } from "@/server/db";
import { json, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { getTransaction } from "@/server/services/transactions";

/** Accepts either the internal id or the public transaction reference (TXN-...). */
export const GET = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await getTransaction(getDb(), actor, id));
});
