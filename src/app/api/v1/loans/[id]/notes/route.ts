import { getDb } from "@/server/db";
import { json, readJson, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { noteSchema } from "@/server/schemas";
import { addLoanNote } from "@/server/services/loans";

export const POST = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { body } = await readJson(req, noteSchema);
  return json(await addLoanNote(getDb(), actor, id, body), 201);
});
