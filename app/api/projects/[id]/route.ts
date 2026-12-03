import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canAccessProject, canManageProject } from "@/lib/permissions";
import {
  createNotification,
  getProjectViewById,
  listTasksForUser,
  requireApiUser,
} from "@/lib/queries";
import type { ProjectStatus } from "@/lib/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!canAccessProject(auth.db, auth.user, id)) {
    return NextResponse.json(
      { error: "Project not found or access denied." },
      { status: 404 }
    );
  }

  const project = getProjectViewById(auth.db, id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const tasks = listTasksForUser(auth.db, auth.user, {
    projectId: id,
    scope: "all",
  });
  return NextResponse.json({ project, tasks });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!canManageProject(auth.db, auth.user, id)) {
    return NextResponse.json(
      {
        error:
          "Only the project manager, team owners/managers, or Admins can update this project.",
      },
      { status: 403 }
    );
  }

  const existing = auth.db
    .prepare("SELECT * FROM projects WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const name = String(body.name ?? existing.name).trim();
    const description = String(body.description ?? existing.description).trim();
    const startDate = String(body.startDate ?? existing.start_date);
    const expectedCompletionDate = String(
      body.expectedCompletionDate ?? existing.expected_completion_date
    );
    const managerId = String(body.managerId ?? existing.manager_id);
    const status = (
      ["planning", "active", "on_hold", "completed"].includes(body.status)
        ? body.status
        : existing.status
    ) as ProjectStatus;

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Project name must be at least 2 characters." },
        { status: 400 }
      );
    }
    if (expectedCompletionDate < startDate) {
      return NextResponse.json(
        { error: "Expected completion date cannot be before start date." },
        { status: 400 }
      );
    }

    const ts = nowIso();
    auth.db
      .prepare(
        `UPDATE projects
         SET name = ?, description = ?, start_date = ?, expected_completion_date = ?, manager_id = ?, status = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        name,
        description,
        startDate,
        expectedCompletionDate,
        managerId,
        status,
        ts,
        id
      );

    // Ensure manager is a project member
    auth.db
      .prepare(
        `INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(generateId("pm"), id, managerId, ts);

    if (managerId !== String(existing.manager_id) && managerId !== auth.user.id) {
      createNotification(auth.db, {
        userId: managerId,
        type: "project_assigned",
        title: "Assigned as project manager",
        message: `${auth.user.name} assigned you as Project Manager for "${name}".`,
        link: `/projects/${id}`,
      });
    }

    if (Array.isArray(body.memberIds)) {
      const nextIds = new Set<string>(body.memberIds.map(String));
      nextIds.add(managerId);

      const currentRows = auth.db
        .prepare("SELECT user_id FROM project_members WHERE project_id = ?")
        .all(id) as { user_id: string }[];
      const currentSet = new Set(currentRows.map((r) => r.user_id));

      for (const uid of currentSet) {
        if (!nextIds.has(uid)) {
          auth.db
            .prepare(
              "DELETE FROM project_members WHERE project_id = ? AND user_id = ?"
            )
            .run(id, uid);
        }
      }

      const insertPm = auth.db.prepare(
        `INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at)
         VALUES (?, ?, ?, ?)`
      );
      for (const uid of nextIds) {
        if (!currentSet.has(uid)) {
          const userExists = auth.db
            .prepare("SELECT id FROM users WHERE id = ?")
            .get(uid);
          if (userExists) {
            insertPm.run(generateId("pm"), id, uid, ts);
            if (uid !== auth.user.id) {
              createNotification(auth.db, {
                userId: uid,
                type: "project_assigned",
                title: "Added to project",
                message: `${auth.user.name} added you to "${name}".`,
                link: `/projects/${id}`,
              });
            }
          }
        }
      }
    }

    if (status !== String(existing.status)) {
      const members = auth.db
        .prepare("SELECT user_id FROM project_members WHERE project_id = ?")
        .all(id) as { user_id: string }[];
      for (const m of members) {
        if (m.user_id !== auth.user.id) {
          createNotification(auth.db, {
            userId: m.user_id,
            type: "project_update",
            title: "Project status updated",
            message: `"${name}" status changed to ${status.replace("_", " ")}.`,
            link: `/projects/${id}`,
          });
        }
      }
    }

    const project = getProjectViewById(auth.db, id);
    return NextResponse.json({ project });
  } catch (err) {
    console.error("Update project error:", err);
    return NextResponse.json(
      { error: "Failed to update project." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!canManageProject(auth.db, auth.user, id)) {
    return NextResponse.json(
      { error: "You do not have permission to delete this project." },
      { status: 403 }
    );
  }

  const existing = auth.db
    .prepare("SELECT id FROM projects WHERE id = ?")
    .get(id);
  if (!existing) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  auth.db.prepare("DELETE FROM projects WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
