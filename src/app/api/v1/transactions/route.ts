import { getDb } from "@/server/db";
import { json, paged, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { listTransactionsQuery } from "@/server/schemas";
import { listTransactions } from "@/server/services/transactions";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, listTransactionsQuery);
  const { items, total } = await listTransactions(getDb(), actor, q);
  return json(paged(items, total, q.page, q.pageSize));
});
