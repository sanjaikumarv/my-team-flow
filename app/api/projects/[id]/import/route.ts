import { NextResponse } from "next/server";
import {
  isValidYmdDate,
  normalizePriority,
  normalizeStatus,
  parseCsv,
} from "@/lib/csv";
import { generateId, nowIso } from "@/lib/db";
import { canManageProject } from "@/lib/permissions";
import {
  createNotification,
  getTaskViewById,
  logTaskActivity,
  requireApiUser,
} from "@/lib/queries";
import type { CsvImportResult, CsvPreviewRow, TaskView } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id: projectId } = await context.params;
  if (!canManageProject(auth.db, auth.user, projectId)) {
    return NextResponse.json(
      {
        error:
          "Only project managers, team owners/managers, or Admins can bulk import tasks.",
      },
      { status: 403 }
    );
  }

  const project = auth.db
    .prepare("SELECT id, name, team_id FROM projects WHERE id = ?")
    .get(projectId) as { id: string; name: string; team_id: string } | undefined;
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const csvText = String(body.csvText ?? "");
    const mode = body.mode === "confirm" ? "confirm" : "preview";

    const rawRows = parseCsv(csvText);
    if (rawRows.length < 2) {
      return NextResponse.json(
        {
          error:
            "CSV must include a header row and at least one task data row.",
        },
        { status: 400 }
      );
    }

    const headers = rawRows[0].map((h) =>
      h.toLowerCase().replace(/[^a-z0-9]/g, "")
    );
    const findCol = (aliases: string[]) =>
      headers.findIndex((h) => aliases.includes(h));

    const titleIdx = findCol(["title", "tasktitle", "name", "task"]);
    const descIdx = findCol(["description", "taskdescription", "details"]);
    const assigneeIdx = findCol([
      "assignee",
      "assigneeemail",
      "assignedto",
      "email",
      "member",
    ]);
    const priorityIdx = findCol(["priority"]);
    const statusIdx = findCol(["status"]);
    const dueIdx = findCol(["duedate", "due", "deadline"]);

    if (titleIdx === -1) {
      return NextResponse.json(
        {
          error:
            'CSV header must include a "title" column (supported headers: title, description, assignee_email, priority, status, due_date).',
        },
        { status: 400 }
      );
    }

    const allUsers = auth.db
      .prepare("SELECT id, name, email FROM users")
      .all() as { id: string; name: string; email: string }[];
    const userByEmail = new Map(
      allUsers.map((u) => [u.email.toLowerCase(), u])
    );

    const previewRows: CsvPreviewRow[] = [];

    for (let i = 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      const title = (row[titleIdx] ?? "").trim();
      const description = descIdx >= 0 ? (row[descIdx] ?? "").trim() : "";
      const assigneeEmail =
        assigneeIdx >= 0 ? (row[assigneeIdx] ?? "").trim() : "";
      const priorityRaw =
        priorityIdx >= 0 ? (row[priorityIdx] ?? "").trim() : "medium";
      const statusRaw =
        statusIdx >= 0 ? (row[statusIdx] ?? "").trim() : "pending";
      const dueDate = dueIdx >= 0 ? (row[dueIdx] ?? "").trim() : "";

      const errors: string[] = [];
      if (title.length < 2) {
        errors.push("Title is required (min 2 characters).");
      }

      const normalizedPriority = normalizePriority(priorityRaw);
      if (!normalizedPriority) {
        errors.push(
          `Invalid priority "${priorityRaw}" (expected low, medium, or high).`
        );
      }

      const normalizedStatus = normalizeStatus(statusRaw);
      if (!normalizedStatus) {
        errors.push(
          `Invalid status "${statusRaw}" (expected pending, in_progress, or completed).`
        );
      }

      if (!isValidYmdDate(dueDate)) {
        errors.push(
          `Invalid due date "${dueDate}" (expected YYYY-MM-DD format).`
        );
      }

      let resolvedAssigneeId: string | null = null;
      let resolvedAssigneeName: string | null = null;
      if (assigneeEmail) {
        const matched = userByEmail.get(assigneeEmail.toLowerCase());
        if (!matched) {
          errors.push(`No registered user found for "${assigneeEmail}".`);
        } else {
          resolvedAssigneeId = matched.id;
          resolvedAssigneeName = matched.name;
        }
      }

      previewRows.push({
        rowNumber: i + 1,
        title,
        description,
        assigneeEmail,
        priority: priorityRaw || "medium",
        status: statusRaw || "pending",
        dueDate,
        valid: errors.length === 0,
        errors,
        resolvedAssigneeId,
        resolvedAssigneeName,
        normalizedPriority: normalizedPriority ?? "medium",
        normalizedStatus: normalizedStatus ?? "pending",
      });
    }

    if (mode === "preview") {
      return NextResponse.json({
        projectName: project.name,
        totalRows: previewRows.length,
        validCount: previewRows.filter((r) => r.valid).length,
        invalidCount: previewRows.filter((r) => !r.valid).length,
        rows: previewRows,
      });
    }

    // Confirm import: insert valid rows and report failed rows
    const ts = nowIso();
    const importedTasks: TaskView[] = [];
    const failedRows: CsvImportResult["failedRows"] = [];

    const insertTask = auth.db.prepare(
      `INSERT INTO tasks (id, project_id, title, description, assignee_id, priority, status, due_date, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of previewRows) {
      if (!r.valid) {
        failedRows.push({
          rowNumber: r.rowNumber,
          title: r.title || "(Untitled row)",
          reason: r.errors.join(" "),
        });
        continue;
      }

      const taskId = generateId("tsk");
      insertTask.run(
        taskId,
        projectId,
        r.title,
        r.description,
        r.resolvedAssigneeId ?? null,
        r.normalizedPriority ?? "medium",
        r.normalizedStatus ?? "pending",
        r.dueDate || null,
        auth.user.id,
        auth.user.id,
        ts,
        ts
      );

      logTaskActivity(auth.db, {
        taskId,
        actorId: auth.user.id,
        action: "created",
        details: `Imported task "${r.title}" via CSV`,
      });

      if (r.resolvedAssigneeId) {
        // Ensure assignee is a project member
        auth.db
          .prepare(
            "INSERT OR IGNORE INTO project_members (id, project_id, user_id, added_at) VALUES (?, ?, ?, ?)"
          )
          .run(generateId("pm"), projectId, r.resolvedAssigneeId, ts);

        logTaskActivity(auth.db, {
          taskId,
          actorId: auth.user.id,
          action: "assigned",
          details: `Assigned to ${r.resolvedAssigneeName}`,
        });

        if (r.resolvedAssigneeId !== auth.user.id) {
          createNotification(auth.db, {
            userId: r.resolvedAssigneeId,
            type: "task_assigned",
            title: "New task assigned",
            message: `${auth.user.name} assigned "${r.title}" to you in ${project.name}.`,
            link: `/tasks/${taskId}`,
          });
        }
      }

      const view = getTaskViewById(auth.db, taskId);
      if (view) importedTasks.push(view);
    }

    const result: CsvImportResult = {
      importedCount: importedTasks.length,
      failedCount: failedRows.length,
      importedTasks,
      failedRows,
    };

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("CSV import error:", err);
    return NextResponse.json(
      { error: "Failed to process CSV import." },
      { status: 500 }
    );
  }
}
