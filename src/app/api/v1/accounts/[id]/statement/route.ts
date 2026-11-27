import { getDb } from "@/server/db";
import { fileResponse, readQuery, route, type IdContext } from "@/server/http";
import { getActor } from "@/server/session";
import { statementQuery } from "@/server/schemas";
import { statementCsv, statementPdf } from "@/server/services/documents";

export const GET = route<IdContext>(async (req, ctx) => {
  const actor = await getActor();
  const { id } = await ctx.params;
  const { format, from, to } = readQuery(req, statementQuery);
  if (format === "csv") {
    const { body, filename } = await statementCsv(getDb(), actor, id, { from, to });
    return fileResponse(body, filename, "text/csv; charset=utf-8");
  }
  const { bytes, filename } = await statementPdf(getDb(), actor, id, { from, to });
  return fileResponse(bytes, filename, "application/pdf");
});
