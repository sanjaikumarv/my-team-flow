import { NextResponse } from "next/server";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { getDb, mapUserRow } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = getDb();
    const row = db
      .prepare("SELECT * FROM users WHERE LOWER(email) = ?")
      .get(email) as Record<string, unknown> | undefined;

    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const user = mapUserRow(row);
    const response = NextResponse.json({ user });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      signSessionToken(user.id),
      getSessionCookieOptions()
    );
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Failed to sign in." }, { status: 500 });
  }
}
