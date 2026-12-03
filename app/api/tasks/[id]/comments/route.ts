import { NextResponse } from "next/server";
import { generateId, nowIso } from "@/lib/db";
import { canAccessProject } from "@/lib/permissions";
import {
  createNotification,
  logTaskActivity,
  requireApiUser,
} from "@/lib/queries";
import type { TaskCommentView } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id: taskId } = await context.params;
  const task = auth.db
    .prepare(
      `SELECT id, project_id, title, assignee_id, created_by
       FROM tasks
       WHERE id = ?`
    )
    .get(taskId) as
    | {
        id: string;
        project_id: string;
        title: string;
        assignee_id: string | null;
        created_by: string;
      }
    | undefined;

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (
    !canAccessProject(auth.db, auth.user, task.project_id) &&
    task.assignee_id !== auth.user.id
  ) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const content = String(body.content ?? "").trim();
    if (!content) {
      return NextResponse.json(
        { error: "Comment cannot be empty." },
        { status: 400 }
      );
    }

    const commentId = generateId("cmt");
    const ts = nowIso();
    auth.db
      .prepare(
        `INSERT INTO task_comments (id, task_id, user_id, content, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(commentId, taskId, auth.user.id, content, ts);

    auth.db
      .prepare("UPDATE tasks SET updated_at = ?, updated_by = ? WHERE id = ?")
      .run(ts, auth.user.id, taskId);

    logTaskActivity(auth.db, {
      taskId,
      actorId: auth.user.id,
      action: "commented",
      details: `Commented: "${content.length > 80 ? `${content.slice(0, 77)}...` : content}"`,
    });

    // Detect @mentions
    const allUsers = auth.db
      .prepare("SELECT id, name, email FROM users")
      .all() as { id: string; name: string; email: string }[];
    const lowerContent = content.toLowerCase();
    const mentionedIds = new Set<string>();
    for (const u of allUsers) {
      if (u.id === auth.user.id) continue;
      const firstName = u.name.split(" ")[0]?.toLowerCase() || "";
      if (
        lowerContent.includes(`@${u.name.toLowerCase()}`) ||
        lowerContent.includes(`@${u.email.toLowerCase()}`) ||
        (firstName.length >= 3 && lowerContent.includes(`@${firstName}`))
      ) {
        mentionedIds.add(u.id);
        createNotification(auth.db, {
          userId: u.id,
          type: "task_mention",
          title: "Mentioned in task discussion",
          message: `${auth.user.name} mentioned you in "${task.title}"`,
          link: `/tasks/${taskId}`,
        });
      }
    }

    // Notify assignee & creator if not already notified via mention
    const commentTargets = new Set<string>();
    if (task.assignee_id && task.assignee_id !== auth.user.id) {
      commentTargets.add(task.assignee_id);
    }
    if (task.created_by !== auth.user.id) {
      commentTargets.add(task.created_by);
    }

    for (const uid of commentTargets) {
      if (!mentionedIds.has(uid)) {
        createNotification(auth.db, {
          userId: uid,
          type: "task_comment",
          title: "New comment on task",
          message: `${auth.user.name} commented on "${task.title}"`,
          link: `/tasks/${taskId}`,
        });
      }
    }

    const comment: TaskCommentView = {
      id: commentId,
      taskId,
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      userAvatarColor: auth.user.avatarColor,
      content,
      createdAt: ts,
    };

    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    console.error("Add comment error:", err);
    return NextResponse.json(
      { error: "Failed to post comment." },
      { status: 500 }
    );
  }
}
