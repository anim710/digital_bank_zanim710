import { getDb } from "@/server/db";
import { idempotencyKey, json, paged, readJson, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { listRequestsQuery, requestSchema } from "@/server/schemas";
import { createRequest, listRequests } from "@/server/services/requests";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, listRequestsQuery);
  const { items, total } = await listRequests(getDb(), actor, q);
  return json(paged(items, total, q.page, q.pageSize));
});

export const POST = route(async (req) => {
  const actor = await getActor();
  const key = idempotencyKey(req);
  const body = await readJson(req, requestSchema);
  return json(await createRequest(getDb(), actor, body, key), 201);
});
