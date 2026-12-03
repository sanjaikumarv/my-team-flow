import { NextResponse } from "next/server";
import { mapUserRow, nowIso } from "@/lib/db";
import { listAllUsers, requireApiUser } from "@/lib/queries";
import type { UserRole } from "@/lib/types";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const users = listAllUsers(auth.db);
  return NextResponse.json({ users });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  if (auth.user.role !== "admin") {
    return NextResponse.json(
      { error: "Only Admins can manage user roles." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const targetUserId = String(body.userId ?? "");
    const role = String(body.role ?? "") as UserRole;

    if (!targetUserId || !["admin", "manager", "member"].includes(role)) {
      return NextResponse.json({ error: "Invalid user or role." }, { status: 400 });
    }

    if (targetUserId === auth.user.id && role !== "admin") {
      return NextResponse.json(
        { error: "You cannot demote your own Admin role." },
        { status: 400 }
      );
    }

    const existing = auth.db
      .prepare("SELECT id FROM users WHERE id = ?")
      .get(targetUserId);
    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    auth.db
      .prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?")
      .run(role, nowIso(), targetUserId);

    const updated = auth.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(targetUserId) as Record<string, unknown>;

    return NextResponse.json({ user: mapUserRow(updated) });
  } catch (err) {
    console.error("Update user role error:", err);
    return NextResponse.json(
      { error: "Failed to update user role." },
      { status: 500 }
    );
  }
}
