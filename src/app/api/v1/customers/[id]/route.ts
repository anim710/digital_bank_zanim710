import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { customerStatusSchema } from "@/server/schemas";
import { getCustomer, setCustomerStatus } from "@/server/services/customers";

export const GET = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  return json(await getCustomer(getDb(), actor, id));
});

export const PATCH = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { status } = await readJson(req, customerStatusSchema);
  return json(await setCustomerStatus(getDb(), actor, id, status));
});
