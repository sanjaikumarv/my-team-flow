import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canAccessProject } from "@/lib/permissions";
import {
  createNotification,
  getTaskViewById,
  listTasksForUser,
  logTaskActivity,
  requireApiUser,
} from "@/lib/queries";
import type { TaskPriority, TaskStatus } from "@/lib/types";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") === "mine" ? "mine" : "all";
  const projectId = searchParams.get("projectId") || undefined;
  const assigneeId = searchParams.get("assigneeId") || undefined;
  const status = searchParams.get("status") || undefined;
  const priority = searchParams.get("priority") || undefined;
  const search = searchParams.get("search") || undefined;

  const tasks = listTasksForUser(auth.db, auth.user, {
    scope,
    projectId,
    assigneeId,
    status,
    priority,
    search,
  });

  return NextResponse.json({ tasks });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const projectId = String(body.projectId ?? "");
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    const assigneeId = body.assigneeId ? String(body.assigneeId) : null;
    const priority = (
      ["low", "medium", "high"].includes(body.priority)
        ? body.priority
        : "medium"
    ) as TaskPriority;
    const status = (
      ["pending", "in_progress", "completed"].includes(body.status)
        ? body.status
        : "pending"
    ) as TaskStatus;
    const dueDate = body.dueDate ? String(body.dueDate).trim() : null;

    if (!projectId || title.length < 2) {
      return NextResponse.json(
        { error: "Project and task title (min 2 chars) are required." },
        { status: 400 }
      );
    }

    if (!canAccessProject(auth.db, auth.user, projectId)) {
      return NextResponse.json(
        { error: "You do not have access to this project." },
        { status: 403 }
      );
    }

    const project = auth.db
      .prepare("SELECT id, name FROM projects WHERE id = ?")
      .get(projectId) as { id: string; name: string } | undefined;
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    let assigneeName: string | null = null;
    if (assigneeId) {
      const assignee = auth.db
        .prepare("SELECT id, name FROM users WHERE id = ?")
        .get(assigneeId) as { id: string; name: string } | undefined;
      if (!assignee) {
        return NextResponse.json(
          { error: "Assigned member not found." },
          { status: 404 }
        );
      }
      assigneeName = assignee.name;
    }

    const taskId = generateId("tsk");
    const ts = nowIso();
    auth.db
      .prepare(
        `INSERT INTO tasks (id, project_id, title, description, assignee_id, priority, status, due_date, created_by, updated_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        taskId,
        projectId,
        title,
        description,
        assigneeId,
        priority,
        status,
        dueDate || null,
        auth.user.id,
        auth.user.id,
        ts,
        ts
      );

    logTaskActivity(auth.db, {
      taskId,
      actorId: auth.user.id,
      action: "created",
      details: `Created task "${title}"`,
    });

    if (assigneeId && assigneeName) {
      auth.db
        .prepare(
          "INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at) VALUES (?, ?, ?, ?)"
        )
        .run(generateId("pm"), projectId, assigneeId, ts);

      logTaskActivity(auth.db, {
        taskId,
        actorId: auth.user.id,
        action: "assigned",
        details: `Assigned to ${assigneeName}`,
      });

      if (assigneeId !== auth.user.id) {
        createNotification(auth.db, {
          userId: assigneeId,
          type: "task_assigned",
          title: "New task assigned",
          message: `${auth.user.name} assigned "${title}" to you in ${project.name}.`,
          link: `/tasks/${taskId}`,
        });
      }
    }

    const task = getTaskViewById(auth.db, taskId);
    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json(
      { error: "Failed to create task." },
      { status: 500 }
    );
  }
}
