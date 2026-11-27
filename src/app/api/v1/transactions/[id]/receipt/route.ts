import { getDb } from "@/server/db";
import { fileResponse, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { transactionReceipt } from "@/server/services/documents";

export const GET = route<IdContext>(async (_req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { bytes, filename } = await transactionReceipt(getDb(), actor, id);
  return fileResponse(bytes, filename, "application/pdf");
});
