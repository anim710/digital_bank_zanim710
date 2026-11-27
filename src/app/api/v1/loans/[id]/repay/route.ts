import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { repaySchema } from "@/server/schemas";
import { repayLoan } from "@/server/services/loans";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const body = await readJson(req, repaySchema);
  return json(await repayLoan(getDb(), actor, id, body));
});
