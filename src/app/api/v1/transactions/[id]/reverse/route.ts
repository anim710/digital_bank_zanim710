import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { reasonSchema } from "@/server/schemas";
import { reverseTransfer } from "@/server/services/transactions";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { reason } = await readJson(req, reasonSchema);
  return json(await reverseTransfer(getDb(), actor, id, reason));
});
