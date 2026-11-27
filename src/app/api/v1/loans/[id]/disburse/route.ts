import { getDb } from "@/server/db";
import { json, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { disburseLoan } from "@/server/services/loans";

export const POST = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await disburseLoan(getDb(), actor, id));
});
