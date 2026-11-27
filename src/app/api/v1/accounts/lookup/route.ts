import { getDb } from "@/server/db";
import { json, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { lookupQuery } from "@/server/schemas";
import { lookupRecipient } from "@/server/services/transfers";

/** Recipient confirmation for the transfer form; returns only a masked holder name. */
export const GET = route(async (req) => {
  const actor = await getActor();
  const { accountNumber } = readQuery(req, lookupQuery);
  return json(await lookupRecipient(getDb(), actor, accountNumber));
});
