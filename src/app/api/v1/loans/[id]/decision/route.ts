import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { loanDecisionSchema } from "@/server/schemas";
import { decideLoan } from "@/server/services/loans";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const body = await readJson(req, loanDecisionSchema);
  return json(await decideLoan(getDb(), actor, id, body));
});
