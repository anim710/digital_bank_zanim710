import { getDb } from "@/server/db";
import { json, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { getLoan } from "@/server/services/loans";

export const GET = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await getLoan(getDb(), actor, id));
});
