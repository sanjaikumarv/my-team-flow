import { NextResponse } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { mapUserRow, nowIso } from "@/lib/db";
import { requireApiUser } from "@/lib/queries";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  return NextResponse.json({ user: auth.user });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const name = String(body.name ?? auth.user.name).trim();
    const email = String(body.email ?? auth.user.email).trim().toLowerCase();
    const jobTitle = String(body.jobTitle ?? auth.user.jobTitle).trim();
    const bio = String(body.bio ?? auth.user.bio).trim();
    const avatarColor = String(body.avatarColor ?? auth.user.avatarColor).trim();

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const conflict = auth.db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ? AND id != ?")
      .get(email, auth.user.id);
    if (conflict) {
      return NextResponse.json(
        { error: "Email is already in use by another account." },
        { status: 409 }
      );
    }

    const prefs = {
      ...auth.user.preferences,
      ...(body.preferences && typeof body.preferences === "object"
        ? {
            emailNotifications:
              typeof body.preferences.emailNotifications === "boolean"
                ? body.preferences.emailNotifications
                : auth.user.preferences.emailNotifications,
            deadlineReminders:
              typeof body.preferences.deadlineReminders === "boolean"
                ? body.preferences.deadlineReminders
                : auth.user.preferences.deadlineReminders,
            defaultTaskView:
              body.preferences.defaultTaskView === "list"
                ? ("list" as const)
                : body.preferences.defaultTaskView === "kanban"
                ? ("kanban" as const)
                : auth.user.preferences.defaultTaskView,
          }
        : {}),
    };

    const ts = nowIso();
    auth.db
      .prepare(
        `UPDATE users
         SET name = ?, email = ?, job_title = ?, bio = ?, avatar_color = ?, preferences_json = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        name,
        email,
        jobTitle,
        bio,
        avatarColor || auth.user.avatarColor,
        JSON.stringify(prefs),
        ts,
        auth.user.id
      );

    const updated = auth.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(auth.user.id) as Record<string, unknown>;

    return NextResponse.json({ user: mapUserRow(updated) });
  } catch (err) {
    console.error("Update profile error:", err);
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");

    if (!currentPassword || newPassword.length < 6) {
      return NextResponse.json(
        {
          error:
            "Current password is required and new password must be at least 6 characters.",
        },
        { status: 400 }
      );
    }

    const row = auth.db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(auth.user.id) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 400 }
      );
    }

    auth.db
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .run(hashPassword(newPassword), nowIso(), auth.user.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { error: "Failed to change password." },
      { status: 500 }
    );
  }
}
