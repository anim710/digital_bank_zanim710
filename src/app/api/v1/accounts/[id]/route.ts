import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { updateAccountSchema } from "@/server/schemas";
import { getAccount, updateAccount } from "@/server/services/accounts";

export const GET = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await getAccount(getDb(), actor, id));
});

export const PATCH = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const body = await readJson(req, updateAccountSchema);
  return json(await updateAccount(getDb(), actor, id, body));
});
