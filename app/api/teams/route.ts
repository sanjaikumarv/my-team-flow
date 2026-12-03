import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import {
  getTeamViewById,
  listInvitationsForUser,
  listTeamsForUser,
  requireApiUser,
} from "@/lib/queries";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const teams = listTeamsForUser(auth.db, auth.user);
  const invitations = listInvitationsForUser(auth.db, auth.user);

  return NextResponse.json({ teams, invitations });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Team name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const teamId = generateId("team");
    const ts = nowIso();

    auth.db
      .prepare(
        `INSERT INTO teams (id, name, description, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(teamId, name, description, auth.user.id, ts, ts);

    auth.db
      .prepare(
        `INSERT INTO team_members (id, team_id, user_id, team_role, joined_at)
         VALUES (?, ?, ?, 'owner', ?)`
      )
      .run(generateId("tm"), teamId, auth.user.id, ts);

    const team = getTeamViewById(auth.db, teamId, auth.user.id);
    return NextResponse.json({ team }, { status: 201 });
  } catch (err) {
    console.error("Create team error:", err);
    return NextResponse.json(
      { error: "Failed to create team." },
      { status: 500 }
    );
  }
}
