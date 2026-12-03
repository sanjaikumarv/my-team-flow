import { NextResponse } from "next/server";
import { listNotificationsForUser, requireApiUser } from "@/lib/queries";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const notifications = listNotificationsForUser(auth.db, auth.user.id);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  auth.db
    .prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?")
    .run(auth.user.id);

  const notifications = listNotificationsForUser(auth.db, auth.user.id);
  return NextResponse.json({ notifications, unreadCount: 0 });
}
