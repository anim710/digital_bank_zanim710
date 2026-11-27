import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { reviewSchema } from "@/server/schemas";
import { reviewRequest } from "@/server/services/requests";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const body = await readJson(req, reviewSchema);
  return json(await reviewRequest(getDb(), actor, id, body));
});
