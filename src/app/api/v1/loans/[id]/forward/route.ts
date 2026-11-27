import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { forwardSchema } from "@/server/schemas";
import { forwardLoan } from "@/server/services/loans";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { note } = await readJson(req, forwardSchema);
  return json(await forwardLoan(getDb(), actor, id, note));
});
