import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { createNotification, getTeamViewById, requireApiUser } from "@/lib/queries";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id: teamId } = await context.params;
  if (!canManageTeam(auth.db, auth.user, teamId)) {
    return NextResponse.json(
      { error: "Only team owners, managers, or admins can manage members." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const userId = String(body.userId ?? "");
    const teamRole = body.teamRole === "manager" ? "manager" : "member";

    const targetUser = auth.db
      .prepare("SELECT id, name FROM users WHERE id = ?")
      .get(userId) as { id: string; name: string } | undefined;
    if (!targetUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const teamRow = auth.db
      .prepare("SELECT name, owner_id FROM teams WHERE id = ?")
      .get(teamId) as { name: string; owner_id: string } | undefined;
    if (!teamRow) {
      return NextResponse.json({ error: "Team not found." }, { status: 404 });
    }

    const existing = auth.db
      .prepare(
        "SELECT id, team_role FROM team_members WHERE team_id = ? AND user_id = ?"
      )
      .get(teamId, userId) as { id: string; team_role: string } | undefined;

    if (existing) {
      if (existing.team_role === "owner") {
        return NextResponse.json(
          { error: "Transfer team ownership before changing the owner's role." },
          { status: 400 }
        );
      }
      auth.db
        .prepare("UPDATE team_members SET team_role = ? WHERE id = ?")
        .run(teamRole, existing.id);
    } else {
      auth.db
        .prepare(
          `INSERT INTO team_members (id, team_id, user_id, team_role, joined_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(generateId("tm"), teamId, userId, teamRole, nowIso());

      createNotification(auth.db, {
        userId,
        type: "team_invitation",
        title: "Added to team",
        message: `${auth.user.name} added you to "${teamRow.name}" as ${teamRole}.`,
        link: `/teams/${teamId}`,
      });
    }

    const team = getTeamViewById(auth.db, teamId, auth.user.id);
    return NextResponse.json({ team });
  } catch (err) {
    console.error("Team member update error:", err);
    return NextResponse.json(
      { error: "Failed to update team member." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id: teamId } = await context.params;
  if (!canManageTeam(auth.db, auth.user, teamId)) {
    return NextResponse.json(
      { error: "Only team owners, managers, or admins can remove members." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId") ?? "";

  const member = auth.db
    .prepare(
      "SELECT id, team_role FROM team_members WHERE team_id = ? AND user_id = ?"
    )
    .get(teamId, userId) as { id: string; team_role: string } | undefined;

  if (!member) {
    return NextResponse.json({ error: "Member not found in team." }, { status: 404 });
  }
  if (member.team_role === "owner") {
    return NextResponse.json(
      { error: "Cannot remove the team owner. Transfer ownership first." },
      { status: 400 }
    );
  }

  auth.db.prepare("DELETE FROM team_members WHERE id = ?").run(member.id);
  const team = getTeamViewById(auth.db, teamId, auth.user.id);
  return NextResponse.json({ team });
}
