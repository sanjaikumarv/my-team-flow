import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import {
  createNotification,
  listInvitationsForUser,
  requireApiUser,
} from "@/lib/queries";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const invitations = listInvitationsForUser(auth.db, auth.user);
  return NextResponse.json(invitations);
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const teamId = String(body.teamId ?? "");
    const inviteeEmail = String(body.email ?? "").trim().toLowerCase();
    const inviteeId = body.userId ? String(body.userId) : "";
    const proposedRole = body.proposedRole === "manager" ? "manager" : "member";

    if (!teamId || (!inviteeEmail && !inviteeId)) {
      return NextResponse.json(
        { error: "Team and registered user email are required." },
        { status: 400 }
      );
    }

    if (!canManageTeam(auth.db, auth.user, teamId)) {
      return NextResponse.json(
        { error: "Only team owners, managers, or admins can invite members." },
        { status: 403 }
      );
    }

    const team = auth.db
      .prepare("SELECT id, name FROM teams WHERE id = ?")
      .get(teamId) as { id: string; name: string } | undefined;
    if (!team) {
      return NextResponse.json({ error: "Team not found." }, { status: 404 });
    }

    const targetUser = (
      inviteeId
        ? auth.db
            .prepare("SELECT id, name, email FROM users WHERE id = ?")
            .get(inviteeId)
        : auth.db
            .prepare("SELECT id, name, email FROM users WHERE LOWER(email) = ?")
            .get(inviteeEmail)
    ) as { id: string; name: string; email: string } | undefined;

    if (!targetUser) {
      return NextResponse.json(
        { error: "No registered user found with that email address." },
        { status: 404 }
      );
    }

    const alreadyMember = auth.db
      .prepare(
        "SELECT id FROM team_members WHERE team_id = ? AND user_id = ?"
      )
      .get(teamId, targetUser.id);
    if (alreadyMember) {
      return NextResponse.json(
        { error: `${targetUser.name} is already a member of this team.` },
        { status: 409 }
      );
    }

    const pending = auth.db
      .prepare(
        "SELECT id FROM team_invitations WHERE team_id = ? AND invitee_id = ? AND status = 'pending'"
      )
      .get(teamId, targetUser.id);
    if (pending) {
      return NextResponse.json(
        { error: `A pending invitation already exists for ${targetUser.name}.` },
        { status: 409 }
      );
    }

    const invId = generateId("inv");
    const ts = nowIso();
    auth.db
      .prepare(
        `INSERT INTO team_invitations (id, team_id, inviter_id, invitee_id, invitee_email, proposed_role, status, created_at, responded_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, NULL)`
      )
      .run(
        invId,
        teamId,
        auth.user.id,
        targetUser.id,
        targetUser.email,
        proposedRole,
        ts
      );

    createNotification(auth.db, {
      userId: targetUser.id,
      type: "team_invitation",
      title: "Team invitation received",
      message: `${auth.user.name} invited you to join "${team.name}" as ${proposedRole}.`,
      link: "/teams",
    });

    const invitations = listInvitationsForUser(auth.db, auth.user);
    return NextResponse.json({ id: invId, invitations }, { status: 201 });
  } catch (err) {
    console.error("Invite error:", err);
    return NextResponse.json(
      { error: "Failed to send team invitation." },
      { status: 500 }
    );
  }
}
