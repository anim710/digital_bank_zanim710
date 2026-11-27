import { getDb } from "@/server/db";
import { json, paged, readQuery, route } from "@/server/http";
import { getActor } from "@/server/session";
import { pageQuery } from "@/server/schemas";
import { listNotifications } from "@/server/services/notifications";

export const GET = route(async (req) => {
  const actor = await getActor();
  const q = readQuery(req, pageQuery);
  const { items, total, unread } = await listNotifications(getDb(), actor, q.page, q.pageSize);
  return json({ ...paged(items, total, q.page, q.pageSize), unread });
});
