import { getDb } from "@/server/db";
import { json, route } from "@/server/http";
import { getActor } from "@/server/session";
import { getProfile } from "@/server/services/security";

export const GET = route(async () => {
  const actor = await getActor();
  return json(await getProfile(getDb(), actor));
});
