import { getDb } from "@/server/db";
import { json, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { dashboardQuery } from "@/server/schemas";
import { customerOverview } from "@/server/services/analytics";

export const GET = route(async (req) => {
  const actor = await getActor();
  const { accountId } = readQuery(req, dashboardQuery);
  return json(await customerOverview(getDb(), actor, accountId));
});
