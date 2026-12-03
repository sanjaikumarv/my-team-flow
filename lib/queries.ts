import { NextResponse } from "next/server";
import type { DatabaseSync } from "node:sqlite";
import { getSessionUserId } from "./auth";
import { generateId, getDb, mapUserRow, nowIso } from "./db";
import { getUserById } from "./permissions";
import type {
  DashboardData,
  NotificationType,
  NotificationView,
  ProjectMemberView,
  ProjectStatus,
  ProjectView,
  ReportsData,
  SafeUser,
  TaskActivityAction,
  TaskPriority,
  TaskStatus,
  TaskView,
  TeamInvitationView,
  TeamMemberView,
  TeamRole,
  TeamView,
} from "./types";

export async function requireApiUser(): Promise<
  | { ok: true; db: DatabaseSync; user: SafeUser }
  | { ok: false; response: NextResponse }
> {
  const userId = await getSessionUserId();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const db = getDb();
  const user = getUserById(db, userId);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { ok: true, db, user };
}

export function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createNotification(
  db: DatabaseSync,
  params: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    link: string;
    dedupeKey?: string;
  }
) {
  const { userId, type, title, message, link, dedupeKey } = params;
  if (dedupeKey) {
    const existing = db
      .prepare(
        "SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?"
      )
      .get(userId, dedupeKey);
    if (existing) return;
  }
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link, is_read, dedupe_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    generateId("ntf"),
    userId,
    type,
    title,
    message,
    link,
    dedupeKey ?? null,
    nowIso()
  );
}

export function logTaskActivity(
  db: DatabaseSync,
  params: {
    taskId: string;
    actorId: string;
    action: TaskActivityAction;
    details: string;
  }
) {
  db.prepare(
    `INSERT INTO task_activities (id, task_id, actor_id, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    generateId("act"),
    params.taskId,
    params.actorId,
    params.action,
    params.details,
    nowIso()
  );
}

export function syncDeadlineNotifications(db: DatabaseSync, userId: string) {
  const user = getUserById(db, userId);
  if (!user || !user.preferences.deadlineReminders) return;

  const today = todayYmd();
  const soon = addDaysYmd(2);

  const tasks = db
    .prepare(
      `SELECT t.id, t.title, t.due_date, p.name as project_name
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.assignee_id = ?
         AND t.status != 'completed'
         AND t.due_date IS NOT NULL
         AND t.due_date != ''
         AND t.due_date <= ?`
    )
    .all(userId, soon) as {
    id: string;
    title: string;
    due_date: string;
    project_name: string;
  }[];

  for (const t of tasks) {
    if (t.due_date < today) {
      createNotification(db, {
        userId,
        type: "task_overdue",
        title: "Task overdue",
        message: `"${t.title}" in ${t.project_name} was due on ${t.due_date}.`,
        link: `/tasks/${t.id}`,
        dedupeKey: `overdue:${t.id}:${today}`,
      });
    } else {
      createNotification(db, {
        userId,
        type: "deadline_approaching",
        title: "Deadline approaching",
        message: `"${t.title}" in ${t.project_name} is due on ${t.due_date}.`,
        link: `/tasks/${t.id}`,
        dedupeKey: `deadline:${t.id}:${today}`,
      });
    }
  }
}

export function listAllUsers(db: DatabaseSync): SafeUser[] {
  const rows = db
    .prepare("SELECT * FROM users ORDER BY name ASC")
    .all() as Record<string, unknown>[];
  return rows.map(mapUserRow);
}

export function listTeamsForUser(db: DatabaseSync, user: SafeUser): TeamView[] {
  const teamRows = (
    user.role === "admin"
      ? db
          .prepare(
            `SELECT t.*, u.name as owner_name
             FROM teams t
             JOIN users u ON u.id = t.owner_id
             ORDER BY t.created_at DESC`
          )
          .all()
      : db
          .prepare(
            `SELECT DISTINCT t.*, u.name as owner_name
             FROM teams t
             JOIN users u ON u.id = t.owner_id
             JOIN team_members tm ON tm.team_id = t.id
             WHERE tm.user_id = ?
             ORDER BY t.created_at DESC`
          )
          .all(user.id)
  ) as Record<string, unknown>[];

  return teamRows.map((row) => buildTeamView(db, row, user.id));
}

export function getTeamViewById(
  db: DatabaseSync,
  teamId: string,
  viewerId: string
): TeamView | null {
  const row = db
    .prepare(
      `SELECT t.*, u.name as owner_name
       FROM teams t
       JOIN users u ON u.id = t.owner_id
       WHERE t.id = ?`
    )
    .get(teamId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return buildTeamView(db, row, viewerId);
}

function buildTeamView(
  db: DatabaseSync,
  row: Record<string, unknown>,
  viewerId: string
): TeamView {
  const teamId = String(row.id);
  const memberRows = db
    .prepare(
      `SELECT tm.*, u.name as user_name, u.email as user_email, u.role as user_role, u.job_title, u.avatar_color
       FROM team_members tm
       JOIN users u ON u.id = tm.user_id
       WHERE tm.team_id = ?
       ORDER BY CASE tm.team_role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, u.name ASC`
    )
    .all(teamId) as Record<string, unknown>[];

  const members: TeamMemberView[] = memberRows.map((m) => ({
    id: String(m.id),
    teamId: String(m.team_id),
    userId: String(m.user_id),
    teamRole: m.team_role as TeamRole,
    joinedAt: String(m.joined_at),
    userName: String(m.user_name),
    userEmail: String(m.user_email),
    userRole: m.user_role as SafeUser["role"],
    jobTitle: String(m.job_title || ""),
    avatarColor: String(m.avatar_color || "#4F46E5"),
  }));

  const projCountRow = db
    .prepare("SELECT COUNT(*) as count FROM projects WHERE team_id = ?")
    .get(teamId) as { count: number };

  const viewerMembership = members.find((m) => m.userId === viewerId);

  return {
    id: teamId,
    name: String(row.name),
    description: String(row.description || ""),
    ownerId: String(row.owner_id),
    ownerName: String(row.owner_name),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    memberCount: members.length,
    projectCount: projCountRow?.count ?? 0,
    myTeamRole: viewerMembership?.teamRole ?? null,
    members,
  };
}

export function listInvitationsForUser(
  db: DatabaseSync,
  user: SafeUser
): { incoming: TeamInvitationView[]; outgoing: TeamInvitationView[] } {
  const incomingRows = db
    .prepare(
      `SELECT i.*, t.name as team_name, inv.name as inviter_name, ine.name as invitee_name
       FROM team_invitations i
       JOIN teams t ON t.id = i.team_id
       JOIN users inv ON inv.id = i.inviter_id
       JOIN users ine ON ine.id = i.invitee_id
       WHERE i.invitee_id = ?
       ORDER BY i.created_at DESC`
    )
    .all(user.id) as Record<string, unknown>[];

  const outgoingRows = (
    user.role === "admin"
      ? db
          .prepare(
            `SELECT i.*, t.name as team_name, inv.name as inviter_name, ine.name as invitee_name
             FROM team_invitations i
             JOIN teams t ON t.id = i.team_id
             JOIN users inv ON inv.id = i.inviter_id
             JOIN users ine ON ine.id = i.invitee_id
             ORDER BY i.created_at DESC`
          )
          .all()
      : db
          .prepare(
            `SELECT i.*, t.name as team_name, inv.name as inviter_name, ine.name as invitee_name
             FROM team_invitations i
             JOIN teams t ON t.id = i.team_id
             JOIN users inv ON inv.id = i.inviter_id
             JOIN users ine ON ine.id = i.invitee_id
             JOIN team_members tm ON tm.team_id = i.team_id AND tm.user_id = ?
             WHERE tm.team_role IN ('owner', 'manager') OR i.inviter_id = ?
             ORDER BY i.created_at DESC`
          )
          .all(user.id, user.id)
  ) as Record<string, unknown>[];

  return {
    incoming: incomingRows.map(mapInvitationRow),
    outgoing: outgoingRows.map(mapInvitationRow),
  };
}

function mapInvitationRow(row: Record<string, unknown>): TeamInvitationView {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    inviterId: String(row.inviter_id),
    inviterName: String(row.inviter_name),
    inviteeId: String(row.invitee_id),
    inviteeName: String(row.invitee_name),
    inviteeEmail: String(row.invitee_email),
    proposedRole: row.proposed_role === "manager" ? "manager" : "member",
    status: row.status as TeamInvitationView["status"],
    createdAt: String(row.created_at),
    respondedAt: row.responded_at ? String(row.responded_at) : null,
  };
}

export function listProjectsForUser(
  db: DatabaseSync,
  user: SafeUser,
  teamId?: string
): ProjectView[] {
  let rows: Record<string, unknown>[];
  if (user.role === "admin") {
    rows = (
      teamId
        ? db
            .prepare(
              `SELECT p.*, t.name as team_name, m.name as manager_name
               FROM projects p
               JOIN teams t ON t.id = p.team_id
               JOIN users m ON m.id = p.manager_id
               WHERE p.team_id = ?
               ORDER BY p.created_at DESC`
            )
            .all(teamId)
        : db
            .prepare(
              `SELECT p.*, t.name as team_name, m.name as manager_name
               FROM projects p
               JOIN teams t ON t.id = p.team_id
               JOIN users m ON m.id = p.manager_id
               ORDER BY p.created_at DESC`
            )
            .all()
    ) as Record<string, unknown>[];
  } else {
    const baseSql = `
      SELECT DISTINCT p.*, t.name as team_name, m.name as manager_name
      FROM projects p
      JOIN teams t ON t.id = p.team_id
      JOIN users m ON m.id = p.manager_id
      LEFT JOIN team_members tm ON tm.team_id = p.team_id AND tm.user_id = ?
      LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
      WHERE (p.manager_id = ? OR tm.user_id IS NOT NULL OR pm.user_id IS NOT NULL)
    `;
    rows = (
      teamId
        ? db
            .prepare(`${baseSql} AND p.team_id = ? ORDER BY p.created_at DESC`)
            .all(user.id, user.id, user.id, teamId)
        : db
            .prepare(`${baseSql} ORDER BY p.created_at DESC`)
            .all(user.id, user.id, user.id)
    ) as Record<string, unknown>[];
  }

  return rows.map((row) => buildProjectView(db, row));
}

export function getProjectViewById(
  db: DatabaseSync,
  projectId: string
): ProjectView | null {
  const row = db
    .prepare(
      `SELECT p.*, t.name as team_name, m.name as manager_name
       FROM projects p
       JOIN teams t ON t.id = p.team_id
       JOIN users m ON m.id = p.manager_id
       WHERE p.id = ?`
    )
    .get(projectId) as Record<string, unknown> | undefined;
  return row ? buildProjectView(db, row) : null;
}

function buildProjectView(
  db: DatabaseSync,
  row: Record<string, unknown>
): ProjectView {
  const projectId = String(row.id);
  const today = todayYmd();

  const stats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
         SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
         SUM(CASE WHEN status != 'completed' AND due_date IS NOT NULL AND due_date != '' AND due_date < ? THEN 1 ELSE 0 END) as overdue
       FROM tasks
       WHERE project_id = ?`
    )
    .get(today, projectId) as Record<string, number | null>;

  const totalTasks = Number(stats.total ?? 0);
  const completedTasks = Number(stats.completed ?? 0);
  const inProgressTasks = Number(stats.in_progress ?? 0);
  const pendingTasks = Number(stats.pending ?? 0);
  const overdueTasks = Number(stats.overdue ?? 0);

  const status = row.status as ProjectStatus;
  const completionPercentage =
    status === "completed" && totalTasks === 0
      ? 100
      : totalTasks > 0
      ? Math.round((completedTasks / totalTasks) * 100)
      : 0;

  const memberRows = db
    .prepare(
      `SELECT pm.added_at, u.id as user_id, u.name, u.email, u.role, u.job_title, u.avatar_color
       FROM project_members pm
       JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ?
       ORDER BY u.name ASC`
    )
    .all(projectId) as Record<string, unknown>[];

  const members: ProjectMemberView[] = memberRows.map((m) => ({
    userId: String(m.user_id),
    name: String(m.name),
    email: String(m.email),
    role: m.role as SafeUser["role"],
    jobTitle: String(m.job_title || ""),
    avatarColor: String(m.avatar_color || "#4F46E5"),
    addedAt: String(m.added_at),
  }));

  return {
    id: projectId,
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    name: String(row.name),
    description: String(row.description || ""),
    startDate: String(row.start_date),
    expectedCompletionDate: String(row.expected_completion_date),
    managerId: String(row.manager_id),
    managerName: String(row.manager_name),
    status,
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    totalTasks,
    completedTasks,
    inProgressTasks,
    pendingTasks,
    overdueTasks,
    completionPercentage,
    members,
  };
}

export function listTasksForUser(
  db: DatabaseSync,
  user: SafeUser,
  filters?: {
    projectId?: string;
    assigneeId?: string;
    status?: string;
    priority?: string;
    search?: string;
    scope?: "mine" | "all";
  }
): TaskView[] {
  const params: (string | number)[] = [];
  const where: string[] = [];

  if (user.role !== "admin") {
    where.push(`(
      p.manager_id = ?
      OR EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = p.team_id AND tm.user_id = ?)
      OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ?)
      OR t.assignee_id = ?
    )`);
    params.push(user.id, user.id, user.id, user.id);
  }

  if (filters?.scope === "mine") {
    where.push("t.assignee_id = ?");
    params.push(user.id);
  }
  if (filters?.projectId && filters.projectId !== "all") {
    where.push("t.project_id = ?");
    params.push(filters.projectId);
  }
  if (filters?.assigneeId && filters.assigneeId !== "all") {
    if (filters.assigneeId === "unassigned") {
      where.push("t.assignee_id IS NULL");
    } else {
      where.push("t.assignee_id = ?");
      params.push(filters.assigneeId);
    }
  }
  if (filters?.status && filters.status !== "all") {
    where.push("t.status = ?");
    params.push(filters.status);
  }
  if (filters?.priority && filters.priority !== "all") {
    where.push("t.priority = ?");
    params.push(filters.priority);
  }
  if (filters?.search?.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    where.push("(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ?)");
    params.push(q, q);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const rows = db
    .prepare(
      `SELECT
         t.*,
         p.name as project_name,
         p.team_id,
         tm_t.name as team_name,
         a.name as assignee_name,
         a.email as assignee_email,
         a.avatar_color as assignee_avatar_color,
         c.name as created_by_name,
         u.name as updated_by_name,
         (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) as comment_count
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       JOIN teams tm_t ON tm_t.id = p.team_id
       LEFT JOIN users a ON a.id = t.assignee_id
       JOIN users c ON c.id = t.created_by
       JOIN users u ON u.id = t.updated_by
       ${whereClause}
       ORDER BY t.updated_at DESC, t.created_at DESC`
    )
    .all(...params) as Record<string, unknown>[];

  const today = todayYmd();
  return rows.map((r) => mapTaskRow(r, today));
}

export function getTaskViewById(
  db: DatabaseSync,
  taskId: string
): TaskView | null {
  const row = db
    .prepare(
      `SELECT
         t.*,
         p.name as project_name,
         p.team_id,
         tm_t.name as team_name,
         a.name as assignee_name,
         a.email as assignee_email,
         a.avatar_color as assignee_avatar_color,
         c.name as created_by_name,
         u.name as updated_by_name,
         (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) as comment_count
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       JOIN teams tm_t ON tm_t.id = p.team_id
       LEFT JOIN users a ON a.id = t.assignee_id
       JOIN users c ON c.id = t.created_by
       JOIN users u ON u.id = t.updated_by
       WHERE t.id = ?`
    )
    .get(taskId) as Record<string, unknown> | undefined;
  return row ? mapTaskRow(row, todayYmd()) : null;
}

function mapTaskRow(row: Record<string, unknown>, today: string): TaskView {
  const dueDate = row.due_date ? String(row.due_date) : null;
  const status = row.status as TaskStatus;
  const isOverdue = Boolean(
    dueDate && dueDate !== "" && status !== "completed" && dueDate < today
  );

  return {
    id: String(row.id),
    projectId: String(row.project_id),
    projectName: String(row.project_name),
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    title: String(row.title),
    description: String(row.description || ""),
    assigneeId: row.assignee_id ? String(row.assignee_id) : null,
    assigneeName: row.assignee_name ? String(row.assignee_name) : null,
    assigneeEmail: row.assignee_email ? String(row.assignee_email) : null,
    assigneeAvatarColor: row.assignee_avatar_color
      ? String(row.assignee_avatar_color)
      : null,
    priority: row.priority as TaskPriority,
    status,
    dueDate,
    createdBy: String(row.created_by),
    createdByName: String(row.created_by_name),
    updatedBy: String(row.updated_by),
    updatedByName: String(row.updated_by_name),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    commentCount: Number(row.comment_count ?? 0),
    isOverdue,
  };
}

export function listNotificationsForUser(
  db: DatabaseSync,
  userId: string
): NotificationView[] {
  syncDeadlineNotifications(db, userId);

  const rows = db
    .prepare(
      `SELECT * FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 100`
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    type: r.type as NotificationType,
    title: String(r.title),
    message: String(r.message),
    link: String(r.link || "/notifications"),
    isRead: Number(r.is_read) === 1,
    createdAt: String(r.created_at),
  }));
}

export function getDashboardData(
  db: DatabaseSync,
  user: SafeUser
): DashboardData {
  syncDeadlineNotifications(db, user.id);

  const projects = listProjectsForUser(db, user);
  // Members see their assigned tasks primarily, while managers/admins see all accessible tasks
  const relevantTasks = listTasksForUser(db, user, {
    scope: user.role === "member" ? "mine" : "all",
  });

  const pendingTasks = relevantTasks.filter((t) => t.status === "pending").length;
  const inProgressTasks = relevantTasks.filter(
    (t) => t.status === "in_progress"
  ).length;
  const completedTasks = relevantTasks.filter(
    (t) => t.status === "completed"
  ).length;
  const overdueTasks = relevantTasks.filter((t) => t.isOverdue).length;

  const overallCompletion =
    projects.length > 0
      ? Math.round(
          projects.reduce((acc, p) => acc + p.completionPercentage, 0) /
            projects.length
        )
      : 0;

  const unreadRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0"
    )
    .get(user.id) as { count: number };

  const invRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM team_invitations WHERE invitee_id = ? AND status = 'pending'"
    )
    .get(user.id) as { count: number };

  return {
    stats: {
      totalProjects: projects.length,
      totalTasks: relevantTasks.length,
      pendingTasks,
      inProgressTasks,
      completedTasks,
      overdueTasks,
      overallCompletion,
    },
    recentProjects: projects.slice(0, 5),
    recentTasks: relevantTasks.slice(0, 6),
    unreadNotifications: unreadRow?.count ?? 0,
    pendingInvitations: invRow?.count ?? 0,
  };
}

export function getReportsData(
  db: DatabaseSync,
  user: SafeUser,
  filters?: {
    teamId?: string;
    projectId?: string;
    startDate?: string;
    endDate?: string;
  }
): ReportsData {
  const today = todayYmd();
  let projects = listProjectsForUser(
    db,
    user,
    filters?.teamId && filters.teamId !== "all" ? filters.teamId : undefined
  );
  if (filters?.projectId && filters.projectId !== "all") {
    projects = projects.filter((p) => p.id === filters.projectId);
  }

  const projectIds = new Set(projects.map((p) => p.id));
  let tasks = listTasksForUser(db, user, { scope: "all" }).filter((t) =>
    projectIds.has(t.projectId)
  );

  if (filters?.startDate) {
    tasks = tasks.filter(
      (t) =>
        (t.dueDate && t.dueDate >= filters.startDate!) ||
        t.createdAt.slice(0, 10) >= filters.startDate!
    );
  }
  if (filters?.endDate) {
    tasks = tasks.filter(
      (t) =>
        (t.dueDate && t.dueDate <= filters.endDate!) ||
        t.createdAt.slice(0, 10) <= filters.endDate!
    );
  }

  const activeProjects = projects.filter((p) => p.status === "active").length;
  const completedProjects = projects.filter(
    (p) => p.status === "completed"
  ).length;
  const delayedProjects = projects.filter(
    (p) =>
      p.status !== "completed" &&
      p.expectedCompletionDate < today
  ).length;

  const overallProgress =
    projects.length > 0
      ? Math.round(
          projects.reduce((sum, p) => sum + p.completionPercentage, 0) /
            projects.length
        )
      : 0;

  const pendingTasks = tasks.filter((t) => t.status === "pending").length;
  const inProgressTasks = tasks.filter(
    (t) => t.status === "in_progress"
  ).length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const overdueTasks = tasks.filter((t) => t.isOverdue).length;
  const completionRate =
    tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

  // Team performance across users involved in the filtered projects or teams
  const allUsers = listAllUsers(db);
  const relevantUserIds = new Set<string>();
  for (const p of projects) {
    relevantUserIds.add(p.managerId);
    for (const m of p.members) relevantUserIds.add(m.userId);
  }
  for (const t of tasks) {
    if (t.assigneeId) relevantUserIds.add(t.assigneeId);
  }

  const teamPerformance = allUsers
    .filter((u) => relevantUserIds.has(u.id))
    .map((u) => {
      const uTasks = tasks.filter((t) => t.assigneeId === u.id);
      const uCompleted = uTasks.filter((t) => t.status === "completed").length;
      const uInProgress = uTasks.filter(
        (t) => t.status === "in_progress"
      ).length;
      const uPending = uTasks.filter((t) => t.status === "pending").length;
      const uOverdue = uTasks.filter((t) => t.isOverdue).length;
      return {
        userId: u.id,
        userName: u.name,
        userEmail: u.email,
        role: u.role,
        avatarColor: u.avatarColor,
        assignedTasks: uTasks.length,
        completedTasks: uCompleted,
        inProgressTasks: uInProgress,
        pendingTasks: uPending,
        overdueTasks: uOverdue,
        productivityRate:
          uTasks.length > 0 ? Math.round((uCompleted / uTasks.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.assignedTasks - a.assignedTasks);

  return {
    projectReport: {
      totalProjects: projects.length,
      activeProjects,
      completedProjects,
      delayedProjects,
      overallProgress,
      projects,
    },
    taskReport: {
      totalTasks: tasks.length,
      pendingTasks,
      inProgressTasks,
      completedTasks,
      overdueTasks,
      completionRate,
      byPriority: {
        low: tasks.filter((t) => t.priority === "low").length,
        medium: tasks.filter((t) => t.priority === "medium").length,
        high: tasks.filter((t) => t.priority === "high").length,
      },
    },
    teamPerformance,
  };
}
