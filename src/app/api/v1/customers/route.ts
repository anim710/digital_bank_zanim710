import { getDb } from "@/server/db";
import { json, paged, readJson, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { listCustomersQuery, registerCustomerSchema } from "@/server/schemas";
import { listCustomers, registerCustomer } from "@/server/services/customers";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, listCustomersQuery);
  const { items, total } = await listCustomers(getDb(), actor, q);
  return json(paged(items, total, q.page, q.pageSize));
});

export const POST = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, registerCustomerSchema);
  return json(await registerCustomer(getDb(), actor, body), 201);
});
