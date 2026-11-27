import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { verifySchema } from "@/server/schemas";
import { verifyCustomer } from "@/server/services/customers";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { decision } = await readJson(req, verifySchema);
  return json(await verifyCustomer(getDb(), actor, id, decision));
});
