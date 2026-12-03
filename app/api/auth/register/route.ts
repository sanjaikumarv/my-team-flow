import { NextResponse } from "next/server";
import {
  getSessionCookieOptions,
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { generateId, getDb, mapUserRow, nowIso, pickAvatarColor } from "@/lib/db";
import type { UserPreferences } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const jobTitle = String(body.jobTitle ?? "").trim();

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
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM users WHERE LOWER(email) = ?")
      .get(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const id = generateId("usr");
    const ts = nowIso();
    const defaultPrefs: UserPreferences = {
      emailNotifications: true,
      deadlineReminders: true,
      defaultTaskView: "kanban",
    };

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, job_title, bio, avatar_color, preferences_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'member', ?, '', ?, ?, ?, ?)`
    ).run(
      id,
      name,
      email,
      hashPassword(password),
      jobTitle || "Team Member",
      pickAvatarColor(email),
      JSON.stringify(defaultPrefs),
      ts,
      ts
    );

    const row = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(id) as Record<string, unknown>;
    const user = mapUserRow(row);

    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      signSessionToken(user.id),
      getSessionCookieOptions()
    );
    return response;
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Failed to register account." },
      { status: 500 }
    );
  }
}
