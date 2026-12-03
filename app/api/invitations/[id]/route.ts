import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import {
  createNotification,
  listInvitationsForUser,
  listTeamsForUser,
  requireApiUser,
} from "@/lib/queries";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const action = body.action === "accept" ? "accepted" : body.action === "reject" ? "rejected" : null;
    if (!action) {
      return NextResponse.json(
        { error: "Action must be 'accept' or 'reject'." },
        { status: 400 }
      );
    }

    const inv = auth.db
      .prepare(
        `SELECT i.*, t.name as team_name
         FROM team_invitations i
         JOIN teams t ON t.id = i.team_id
         WHERE i.id = ?`
      )
      .get(id) as
      | {
          id: string;
          team_id: string;
          team_name: string;
          inviter_id: string;
          invitee_id: string;
          proposed_role: "manager" | "member";
          status: string;
        }
      | undefined;

    if (!inv) {
      return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
    }
    if (inv.invitee_id !== auth.user.id && auth.user.role !== "admin") {
      return NextResponse.json(
        { error: "You can only respond to your own invitations." },
        { status: 403 }
      );
    }
    if (inv.status !== "pending") {
      return NextResponse.json(
        { error: "This invitation has already been processed." },
        { status: 400 }
      );
    }

    const ts = nowIso();
    auth.db
      .prepare(
        "UPDATE team_invitations SET status = ?, responded_at = ? WHERE id = ?"
      )
      .run(action, ts, id);

    if (action === "accepted") {
      const exists = auth.db
        .prepare(
          "SELECT id FROM team_members WHERE team_id = ? AND user_id = ?"
        )
        .get(inv.team_id, inv.invitee_id);
      if (!exists) {
        auth.db
          .prepare(
            `INSERT INTO team_members (id, team_id, user_id, team_role, joined_at)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(generateId("tm"), inv.team_id, inv.invitee_id, inv.proposed_role, ts);
      }

      createNotification(auth.db, {
        userId: inv.inviter_id,
        type: "team_invitation",
        title: "Invitation accepted",
        message: `${auth.user.name} accepted your invitation to join "${inv.team_name}".`,
        link: `/teams/${inv.team_id}`,
      });
    } else {
      createNotification(auth.db, {
        userId: inv.inviter_id,
        type: "team_invitation",
        title: "Invitation declined",
        message: `${auth.user.name} declined the invitation to join "${inv.team_name}".`,
        link: `/teams/${inv.team_id}`,
      });
    }

    const teams = listTeamsForUser(auth.db, auth.user);
    const invitations = listInvitationsForUser(auth.db, auth.user);
    return NextResponse.json({ teams, invitations });
  } catch (err) {
    console.error("Invitation response error:", err);
    return NextResponse.json(
      { error: "Failed to process invitation." },
      { status: 500 }
    );
  }
}
