import { getDb } from "@/server/db";
import { json, readJson, route } from "@/server/http";
import { getActor } from "@/server/session";
import { settingsSchema } from "@/server/schemas";
import { getSettings, updateSettings } from "@/server/services/settings";

// Every signed-in user may read the limits (customers see them on the transfer form); only admins change them.
export const GET = route(async () => {
  await getActor();
  return json(await getSettings(getDb()));
});

export const PUT = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, settingsSchema);
  return json(await updateSettings(getDb(), actor, body));
});
