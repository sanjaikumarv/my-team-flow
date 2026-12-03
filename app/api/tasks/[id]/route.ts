import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canAccessProject, canEditOrDeleteTask } from "@/lib/permissions";
import {
  createNotification,
  getTaskViewById,
  logTaskActivity,
  requireApiUser,
} from "@/lib/queries";
import type {
  TaskActivityView,
  TaskCommentView,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";

function formatStatusLabel(s: TaskStatus): string {
  if (s === "in_progress") return "In Progress";
  if (s === "completed") return "Completed";
  return "Pending";
}

function formatPriorityLabel(p: TaskPriority): string {
  return p.charAt(0).toUpperCase() + p.slice(1);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const task = getTaskViewById(auth.db, id);
  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (
    !canAccessProject(auth.db, auth.user, task.projectId) &&
    task.assigneeId !== auth.user.id
  ) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  const commentRows = auth.db
    .prepare(
      `SELECT tc.*, u.name as user_name, u.role as user_role, u.avatar_color as user_avatar_color
       FROM task_comments tc
       JOIN users u ON u.id = tc.user_id
       WHERE tc.task_id = ?
       ORDER BY tc.created_at ASC`
    )
    .all(id) as Record<string, unknown>[];

  const comments: TaskCommentView[] = commentRows.map((c) => ({
    id: String(c.id),
    taskId: String(c.task_id),
    userId: String(c.user_id),
    userName: String(c.user_name),
    userRole: c.user_role as TaskCommentView["userRole"],
    userAvatarColor: String(c.user_avatar_color || "#4F46E5"),
    content: String(c.content),
    createdAt: String(c.created_at),
  }));

  const activityRows = auth.db
    .prepare(
      `SELECT ta.*, u.name as actor_name, u.avatar_color as actor_avatar_color
       FROM task_activities ta
       JOIN users u ON u.id = ta.actor_id
       WHERE ta.task_id = ?
       ORDER BY ta.created_at DESC`
    )
    .all(id) as Record<string, unknown>[];

  const activities: TaskActivityView[] = activityRows.map((a) => ({
    id: String(a.id),
    taskId: String(a.task_id),
    actorId: String(a.actor_id),
    actorName: String(a.actor_name),
    actorAvatarColor: String(a.actor_avatar_color || "#4F46E5"),
    action: a.action as TaskActivityView["action"],
    details: String(a.details),
    createdAt: String(a.created_at),
  }));

  return NextResponse.json({ task, comments, activities });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = auth.db
    .prepare(
      `SELECT t.*, p.name as project_name
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.id = ?`
    )
    .get(id) as
    | {
        id: string;
        project_id: string;
        project_name: string;
        title: string;
        description: string;
        assignee_id: string | null;
        priority: TaskPriority;
        status: TaskStatus;
        due_date: string | null;
        created_by: string;
      }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const isStatusOnly =
      Object.keys(body).length === 1 && body.status !== undefined;

    if (
      !canEditOrDeleteTask(
        auth.db,
        auth.user,
        existing,
        isStatusOnly ? "status" : "edit"
      )
    ) {
      return NextResponse.json(
        { error: "You do not have permission to edit this task." },
        { status: 403 }
      );
    }

    const title =
      body.title !== undefined ? String(body.title).trim() : existing.title;
    const description =
      body.description !== undefined
        ? String(body.description).trim()
        : existing.description;
    const assigneeId =
      body.assigneeId !== undefined
        ? body.assigneeId
          ? String(body.assigneeId)
          : null
        : existing.assignee_id;
    const priority = (
      ["low", "medium", "high"].includes(body.priority)
        ? body.priority
        : existing.priority
    ) as TaskPriority;
    const status = (
      ["pending", "in_progress", "completed"].includes(body.status)
        ? body.status
        : existing.status
    ) as TaskStatus;
    const dueDate =
      body.dueDate !== undefined
        ? body.dueDate
          ? String(body.dueDate).trim()
          : null
        : existing.due_date;

    if (title.length < 2) {
      return NextResponse.json(
        { error: "Task title must be at least 2 characters." },
        { status: 400 }
      );
    }

    const ts = nowIso();
    auth.db
      .prepare(
        `UPDATE tasks
         SET title = ?, description = ?, assignee_id = ?, priority = ?, status = ?, due_date = ?, updated_by = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        title,
        description,
        assigneeId,
        priority,
        status,
        dueDate || null,
        auth.user.id,
        ts,
        id
      );

    // Log granular activities
    if (status !== existing.status) {
      logTaskActivity(auth.db, {
        taskId: id,
        actorId: auth.user.id,
        action: "status_changed",
        details: `Changed status from ${formatStatusLabel(existing.status)} to ${formatStatusLabel(status)}`,
      });
    }

    if (priority !== existing.priority) {
      logTaskActivity(auth.db, {
        taskId: id,
        actorId: auth.user.id,
        action: "priority_changed",
        details: `Changed priority from ${formatPriorityLabel(existing.priority)} to ${formatPriorityLabel(priority)}`,
      });
    }

    if ((dueDate || null) !== (existing.due_date || null)) {
      logTaskActivity(auth.db, {
        taskId: id,
        actorId: auth.user.id,
        action: "due_date_changed",
        details: dueDate
          ? `Set due date to ${dueDate}${existing.due_date ? ` (was ${existing.due_date})` : ""}`
          : `Cleared due date (was ${existing.due_date})`,
      });
    }

    if (assigneeId !== existing.assignee_id) {
      if (assigneeId) {
        const assigneeRow = auth.db
          .prepare("SELECT name FROM users WHERE id = ?")
          .get(assigneeId) as { name: string } | undefined;

        auth.db
          .prepare(
            "INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at) VALUES (?, ?, ?, ?)"
          )
          .run(generateId("pm"), existing.project_id, assigneeId, ts);

        logTaskActivity(auth.db, {
          taskId: id,
          actorId: auth.user.id,
          action: "assigned",
          details: `Assigned task to ${assigneeRow?.name ?? "member"}`,
        });

        if (assigneeId !== auth.user.id) {
          createNotification(auth.db, {
            userId: assigneeId,
            type: "task_assigned",
            title: "Task assigned to you",
            message: `${auth.user.name} assigned "${title}" to you in ${existing.project_name}.`,
            link: `/tasks/${id}`,
          });
        }
      } else {
        logTaskActivity(auth.db, {
          taskId: id,
          actorId: auth.user.id,
          action: "assigned",
          details: "Unassigned task",
        });
      }
    }

    if (title !== existing.title || description !== existing.description) {
      logTaskActivity(auth.db, {
        taskId: id,
        actorId: auth.user.id,
        action: "updated",
        details:
          title !== existing.title
            ? `Updated title to "${title}" and task details`
            : "Updated task description",
      });
    }

    // Notify creator/assignee on status or major updates
    const notifyTargets = new Set<string>();
    if (existing.created_by !== auth.user.id) notifyTargets.add(existing.created_by);
    if (assigneeId && assigneeId !== auth.user.id && assigneeId !== existing.assignee_id) {
      // already sent task_assigned above
    } else if (assigneeId && assigneeId !== auth.user.id && status !== existing.status) {
      notifyTargets.add(assigneeId);
    }

    if (status !== existing.status) {
      for (const uid of notifyTargets) {
        createNotification(auth.db, {
          userId: uid,
          type: "task_update",
          title: "Task status updated",
          message: `${auth.user.name} marked "${title}" as ${formatStatusLabel(status)}.`,
          link: `/tasks/${id}`,
        });
      }
    }

    const task = getTaskViewById(auth.db, id);
    return NextResponse.json({ task });
  } catch (err) {
    console.error("Update task error:", err);
    return NextResponse.json(
      { error: "Failed to update task." },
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
  const existing = auth.db
    .prepare("SELECT project_id, assignee_id, created_by FROM tasks WHERE id = ?")
    .get(id) as
    | { project_id: string; assignee_id: string | null; created_by: string }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (!canEditOrDeleteTask(auth.db, auth.user, existing, "delete")) {
    return NextResponse.json(
      { error: "You do not have permission to delete this task." },
      { status: 403 }
    );
  }

  auth.db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
