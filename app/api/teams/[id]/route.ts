import { NextResponse } from "next/server";
import { nowIso } from "@/lib/db";
import { canAccessTeam, canManageTeam, getTeamRole } from "@/lib/permissions";
import {
  createNotification,
  getTeamViewById,
  listProjectsForUser,
  requireApiUser,
} from "@/lib/queries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!canAccessTeam(auth.db, auth.user, id)) {
    return NextResponse.json({ error: "Team not found or access denied." }, { status: 404 });
  }

  const team = getTeamViewById(auth.db, id, auth.user.id);
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  const projects = listProjectsForUser(auth.db, auth.user, id);
  return NextResponse.json({ team, projects });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!canManageTeam(auth.db, auth.user, id)) {
    return NextResponse.json(
      { error: "Only team owners, managers, or admins can update this team." },
      { status: 403 }
    );
  }

  const existing = auth.db
    .prepare("SELECT * FROM teams WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const name = String(body.name ?? existing.name).trim();
    const description = String(body.description ?? existing.description).trim();
    const newOwnerId = body.ownerId ? String(body.ownerId) : String(existing.owner_id);

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Team name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const ts = nowIso();

    if (newOwnerId !== String(existing.owner_id)) {
      const currentTeamRole = getTeamRole(auth.db, id, auth.user.id);
      if (auth.user.role !== "admin" && currentTeamRole !== "owner") {
        return NextResponse.json(
          { error: "Only the current team owner or an Admin can transfer team ownership." },
          { status: 403 }
        );
      }

      const targetMember = auth.db
        .prepare("SELECT id FROM team_members WHERE team_id = ? AND user_id = ?")
        .get(id, newOwnerId);
      if (!targetMember) {
        return NextResponse.json(
          { error: "New owner must already be a member of the team." },
          { status: 400 }
        );
      }

      auth.db
        .prepare(
          "UPDATE team_members SET team_role = 'manager' WHERE team_id = ? AND user_id = ?"
        )
        .run(id, String(existing.owner_id));
      auth.db
        .prepare(
          "UPDATE team_members SET team_role = 'owner' WHERE team_id = ? AND user_id = ?"
        )
        .run(id, newOwnerId);

      createNotification(auth.db, {
        userId: newOwnerId,
        type: "project_update",
        title: "Team ownership transferred",
        message: `${auth.user.name} made you the owner of "${name}".`,
        link: `/teams/${id}`,
      });
    }

    auth.db
      .prepare(
        "UPDATE teams SET name = ?, description = ?, owner_id = ?, updated_at = ? WHERE id = ?"
      )
      .run(name, description, newOwnerId, ts, id);

    const team = getTeamViewById(auth.db, id, auth.user.id);
    return NextResponse.json({ team });
  } catch (err) {
    console.error("Update team error:", err);
    return NextResponse.json({ error: "Failed to update team." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const team = auth.db
    .prepare("SELECT owner_id FROM teams WHERE id = ?")
    .get(id) as { owner_id: string } | undefined;

  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }

  if (auth.user.role !== "admin" && team.owner_id !== auth.user.id) {
    return NextResponse.json(
      { error: "Only the team owner or an Admin can delete a team." },
      { status: 403 }
    );
  }

  auth.db.prepare("DELETE FROM teams WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
