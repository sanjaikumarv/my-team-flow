import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/queries";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  auth.db
    .prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")
    .run(id, auth.user.id);

  return NextResponse.json({ ok: true });
}
