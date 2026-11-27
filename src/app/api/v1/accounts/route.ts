import { getDb } from "@/server/db";
import { json, paged, readJson, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { listAccountsQuery, openAccountSchema } from "@/server/schemas";
import { listAccounts, openAccount } from "@/server/services/accounts";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, listAccountsQuery);
  const { items, total } = await listAccounts(getDb(), actor, q);
  return json(paged(items, total, q.page, q.pageSize));
});

export const POST = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, openAccountSchema);
  return json(await openAccount(getDb(), actor, body), 201);
});
