import { getDb } from "@/server/db";
import { json, paged, readJson, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { listLoansQuery, loanApplySchema } from "@/server/schemas";
import { applyForLoan, listLoans } from "@/server/services/loans";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, listLoansQuery);
  const { items, total } = await listLoans(getDb(), actor, q);
  return json(paged(items, total, q.page, q.pageSize));
});

export const POST = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, loanApplySchema);
  return json(await applyForLoan(getDb(), actor, body), 201);
});
