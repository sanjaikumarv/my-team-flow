import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canCreateProjectInTeam } from "@/lib/permissions";
import {
  createNotification,
  getProjectViewById,
  listProjectsForUser,
  requireApiUser,
} from "@/lib/queries";
import type { ProjectStatus } from "@/lib/types";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const teamId = searchParams.get("teamId") || undefined;
  const projects = listProjectsForUser(auth.db, auth.user, teamId);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const teamId = String(body.teamId ?? "");
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const startDate = String(body.startDate ?? "");
    const expectedCompletionDate = String(body.expectedCompletionDate ?? "");
    const managerId = String(body.managerId ?? auth.user.id);
    const status = (
      ["planning", "active", "on_hold", "completed"].includes(body.status)
        ? body.status
        : "active"
    ) as ProjectStatus;
    const memberIds: string[] = Array.isArray(body.memberIds)
      ? body.memberIds.map(String)
      : [];

    if (!teamId || name.length < 2 || !startDate || !expectedCompletionDate) {
      return NextResponse.json(
        {
          error:
            "Team, project name, start date, and expected completion date are required.",
        },
        { status: 400 }
      );
    }

    if (!canCreateProjectInTeam(auth.db, auth.user, teamId)) {
      return NextResponse.json(
        {
          error:
            "Only team owners, team managers, or Admins can create projects in this team.",
        },
        { status: 403 }
      );
    }

    if (expectedCompletionDate < startDate) {
      return NextResponse.json(
        { error: "Expected completion date cannot be before start date." },
        { status: 400 }
      );
    }

    const projectId = generateId("proj");
    const ts = nowIso();

    auth.db
      .prepare(
        `INSERT INTO projects (id, team_id, name, description, start_date, expected_completion_date, manager_id, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        projectId,
        teamId,
        name,
        description,
        startDate,
        expectedCompletionDate,
        managerId,
        status,
        auth.user.id,
        ts,
        ts
      );

    const uniqueMembers = new Set<string>([managerId, auth.user.id, ...memberIds]);
    const insertMember = auth.db.prepare(
      `INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at)
       VALUES (?, ?, ?, ?)`
    );
    for (const uid of uniqueMembers) {
      const exists = auth.db
        .prepare("SELECT id FROM users WHERE id = ?")
        .get(uid);
      if (exists) {
        insertMember.run(generateId("pm"), projectId, uid, ts);
        if (uid !== auth.user.id) {
          createNotification(auth.db, {
            userId: uid,
            type: "project_assigned",
            title:
              uid === managerId
                ? "Assigned as project manager"
                : "Added to project",
            message: `${auth.user.name} assigned you to "${name}".`,
            link: `/projects/${projectId}`,
          });
        }
      }
    }

    const project = getProjectViewById(auth.db, projectId);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    console.error("Create project error:", err);
    return NextResponse.json(
      { error: "Failed to create project." },
      { status: 500 }
    );
  }
}
