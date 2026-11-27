import { getDb } from "@/server/db";
import { json, readJson, route } from "@/server/http";
import { getActor } from "@/server/session";
import { otpSchema } from "@/server/schemas";
import { issueOtp } from "@/server/services/security";

/** Issues a step-up verification code; it is delivered to the user's notification centre (simulated SMS). */
export const POST = route(async (req) => {
  const actor = await getActor();
  const { purpose } = await readJson(req, otpSchema);
  return json(await issueOtp(getDb(), actor, purpose), 201);
});
