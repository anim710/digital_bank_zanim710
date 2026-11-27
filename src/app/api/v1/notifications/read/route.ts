import { getDb } from "@/server/db";
import { json, readJson, route } from "@/server/http";
import { getActor } from "@/server/session";
import { markReadSchema } from "@/server/schemas";
import { markNotificationsRead } from "@/server/services/notifications";

export const POST = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, markReadSchema);
  return json(await markNotificationsRead(getDb(), actor, "all" in body ? "all" : body.ids));
});
