import { getDb } from "@/server/db";
import { readJson, route } from "@/server/http";
import { getActor } from "@/server/session";
import { pinSchema } from "@/server/schemas";
import { setPin } from "@/server/services/security";

export const PUT = route(async (req) => {
  const actor = await getActor();
  const body = await readJson(req, pinSchema);
  await setPin(getDb(), actor, body.password, body.pin);
  return new Response(null, { status: 204 });
});
