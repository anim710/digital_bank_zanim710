import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { reasonSchema } from "@/server/schemas";
import { clearFlag, flagTransaction } from "@/server/services/transactions";

/** Staff or admin flag for review. */
export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { reason } = await readJson(req, reasonSchema);
  return json(await flagTransaction(getDb(), actor, id, reason));
});

/** Admin clears a flag after review. */
export const DELETE = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await clearFlag(getDb(), actor, id));
});
