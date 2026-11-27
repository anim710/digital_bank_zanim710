import { getDb } from "@/server/db";
import { json, route } from "@/server/http";
import { getActor } from "@/server/session";
import { bankOverview } from "@/server/services/analytics";

export const GET = route(async () => {
  const actor = await getActor();
  return json(await bankOverview(getDb(), actor));
});
