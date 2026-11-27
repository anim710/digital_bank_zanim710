import "server-only";
import type { Db, Tx } from "../db";
import type { Actor } from "../authz";

export type NotificationKind = "MONEY_IN" | "TRANSFER" | "REQUEST" | "LOAN" | "SECURITY" | "REVIEW";

type Message = { title: string; body: string; kind: NotificationKind; link?: string };

export function notify(db: Db | Tx, userId: string, message: Message) {
  return db.notification.create({ data: { userId, ...message } });
}

export async function notifyRoles(db: Db | Tx, roles: ("ADMIN" | "STAFF")[], message: Message) {
  const users = await db.user.findMany({ where: { role: { in: roles }, status: "ACTIVE" }, select: { id: true } });
  if (users.length === 0) return;
  await db.notification.createMany({ data: users.map((u) => ({ userId: u.id, ...message })) });
}

export async function listNotifications(db: Db, actor: Actor, page: number, pageSize: number) {
  const where = { userId: actor.id };
  const [items, total, unread] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    db.notification.count({ where }),
    db.notification.count({ where: { ...where, read: false } }),
  ]);
  return { items, total, unread };
}

export async function markNotificationsRead(db: Db, actor: Actor, ids: string[] | "all") {
  const where = ids === "all" ? { userId: actor.id, read: false } : { userId: actor.id, id: { in: ids } };
  const { count } = await db.notification.updateMany({ where, data: { read: true } });
  return { updated: count };
}
