import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { hashPassword } from "./auth";
import type {
  SafeUser,
  UserPreferences,
  UserRole,
} from "./types";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "teamflow.db");

declare global {
  var __teamflowDb: DatabaseSync | undefined;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function dateOffsetYmd(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

const AVATAR_COLORS = [
  "#4F46E5", // Indigo
  "#0EA5E9", // Sky
  "#10B981", // Emerald
  "#F59E0B", // Amber
  "#EC4899", // Pink
  "#8B5CF6", // Violet
  "#06B6D4", // Cyan
  "#EF4444", // Rose
];

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getDb(): DatabaseSync {
  if (globalThis.__teamflowDb) {
    return globalThis.__teamflowDb;
  }

  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  initSchema(db);
  seedIfEmpty(db);

  globalThis.__teamflowDb = db;
  return db;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'manager', 'member')),
      job_title TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#4F46E5',
      preferences_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      team_role TEXT NOT NULL CHECK(team_role IN ('owner', 'manager', 'member')),
      joined_at TEXT NOT NULL,
      UNIQUE(team_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS team_invitations (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_email TEXT NOT NULL,
      proposed_role TEXT NOT NULL CHECK(proposed_role IN ('manager', 'member')) DEFAULT 'member',
      status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'rejected')) DEFAULT 'pending',
      created_at TEXT NOT NULL,
      responded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_date TEXT NOT NULL,
      expected_completion_date TEXT NOT NULL,
      manager_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK(status IN ('planning', 'active', 'on_hold', 'completed')) DEFAULT 'active',
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS project_members (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      added_at TEXT NOT NULL,
      UNIQUE(project_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
      status TEXT NOT NULL CHECK(status IN ('pending', 'in_progress', 'completed')) DEFAULT 'pending',
      due_date TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      updated_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS task_comments (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS task_activities (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK(action IN ('created', 'assigned', 'status_changed', 'priority_changed', 'due_date_changed', 'updated', 'commented')),
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '/notifications',
      is_read INTEGER NOT NULL DEFAULT 0,
      dedupe_key TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, status);
    CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id, status);
    CREATE INDEX IF NOT EXISTS idx_task_activities_task ON task_activities(task_id, created_at);
  `);
}

function seedIfEmpty(db: DatabaseSync) {
  const row = db.prepare("SELECT COUNT(*) as count FROM users").get() as {
    count: number;
  };
  if (row && row.count > 0) return;

  const ts = nowIso();
  const demoPass = hashPassword("Password123!");
  const defaultPrefs = JSON.stringify({
    emailNotifications: true,
    deadlineReminders: true,
    defaultTaskView: "kanban",
  } satisfies UserPreferences);

  const users: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    jobTitle: string;
    bio: string;
    color: string;
  }[] = [
    {
      id: "usr_admin",
      name: "Elena Vance",
      email: "admin@teamflow.app",
      role: "admin",
      jobTitle: "VP of Operations",
      bio: "Workspace administrator overseeing engineering, product delivery, and cross-team velocity.",
      color: "#4F46E5",
    },
    {
      id: "usr_manager1",
      name: "Marcus Chen",
      email: "manager@teamflow.app",
      role: "manager",
      jobTitle: "Engineering Manager",
      bio: "Leading Core Platform and Mobile Experience initiatives.",
      color: "#0EA5E9",
    },
    {
      id: "usr_manager2",
      name: "Priya Nair",
      email: "priya@teamflow.app",
      role: "manager",
      jobTitle: "Product Design Lead",
      bio: "Coordinating design systems, customer research, and release readiness.",
      color: "#8B5CF6",
    },
    {
      id: "usr_member1",
      name: "Alex Rivera",
      email: "member@teamflow.app",
      role: "member",
      jobTitle: "Senior Full-Stack Engineer",
      bio: "Building APIs, real-time collaboration tools, and analytics dashboards.",
      color: "#10B981",
    },
    {
      id: "usr_member2",
      name: "Sofia Morales",
      email: "sofia@teamflow.app",
      role: "member",
      jobTitle: "Frontend Engineer",
      bio: "Focused on accessible interfaces, motion, and responsive design.",
      color: "#EC4899",
    },
    {
      id: "usr_member3",
      name: "Jordan Brooks",
      email: "jordan@teamflow.app",
      role: "member",
      jobTitle: "QA & Release Specialist",
      bio: "Automating end-to-end test suites and monitoring release quality.",
      color: "#F59E0B",
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, job_title, bio, avatar_color, preferences_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const u of users) {
    insertUser.run(
      u.id,
      u.name,
      u.email,
      demoPass,
      u.role,
      u.jobTitle,
      u.bio,
      u.color,
      defaultPrefs,
      ts,
      ts
    );
  }

  // Teams
  const insertTeam = db.prepare(`
    INSERT INTO teams (id, name, description, owner_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertTeam.run(
    "team_core",
    "Core Platform Engineering",
    "Architecture, backend APIs, cloud infrastructure, and developer productivity.",
    "usr_manager1",
    ts,
    ts
  );
  insertTeam.run(
    "team_growth",
    "Product Design & Growth",
    "Customer onboarding, design systems, analytics, and launch readiness.",
    "usr_manager2",
    ts,
    ts
  );

  // Team members
  const insertTeamMember = db.prepare(`
    INSERT INTO team_members (id, team_id, user_id, team_role, joined_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertTeamMember.run("tm_1", "team_core", "usr_manager1", "owner", ts);
  insertTeamMember.run("tm_2", "team_core", "usr_admin", "manager", ts);
  insertTeamMember.run("tm_3", "team_core", "usr_member1", "member", ts);
  insertTeamMember.run("tm_4", "team_core", "usr_member3", "member", ts);

  insertTeamMember.run("tm_5", "team_growth", "usr_manager2", "owner", ts);
  insertTeamMember.run("tm_6", "team_growth", "usr_member2", "member", ts);
  insertTeamMember.run("tm_7", "team_growth", "usr_member1", "member", ts);

  // Pending invitation (Jordan invited to Product Design & Growth)
  db.prepare(`
    INSERT INTO team_invitations (id, team_id, inviter_id, invitee_id, invitee_email, proposed_role, status, created_at, responded_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, NULL)
  `).run(
    "inv_1",
    "team_growth",
    "usr_manager2",
    "usr_member3",
    "jordan@teamflow.app",
    "member",
    ts
  );

  // Projects
  const insertProject = db.prepare(`
    INSERT INTO projects (id, team_id, name, description, start_date, expected_completion_date, manager_id, status, created_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertProject.run(
    "proj_v2",
    "team_core",
    "TeamFlow 2.0 API & Workspace Engine",
    "Deliver role-based access control, real-time notifications, bulk CSV task import, and reporting exports.",
    dateOffsetYmd(-21),
    dateOffsetYmd(14),
    "usr_manager1",
    "active",
    "usr_manager1",
    ts,
    ts
  );

  insertProject.run(
    "proj_mobile",
    "team_core",
    "Mobile Sync & Offline Queue",
    "Background task synchronization and push notification digests for mobile field teams.",
    dateOffsetYmd(-30),
    dateOffsetYmd(-2), // Delayed/past expected date for realistic reporting
    "usr_manager1",
    "active",
    "usr_admin",
    ts,
    ts
  );

  insertProject.run(
    "proj_design",
    "team_growth",
    "Unified SaaS Design System",
    "Accessible component library, Kanban cards, data visualization tokens, and onboarding checklist.",
    dateOffsetYmd(-40),
    dateOffsetYmd(-5),
    "usr_manager2",
    "completed",
    "usr_manager2",
    ts,
    ts
  );

  // Project members
  const insertPM = db.prepare(`
    INSERT INTO project_members (id, project_id, user_id, added_at)
    VALUES (?, ?, ?, ?)
  `);
  [
    ["pm_1", "proj_v2", "usr_manager1"],
    ["pm_2", "proj_v2", "usr_member1"],
    ["pm_3", "proj_v2", "usr_member3"],
    ["pm_4", "proj_v2", "usr_admin"],
    ["pm_5", "proj_mobile", "usr_manager1"],
    ["pm_6", "proj_mobile", "usr_member1"],
    ["pm_7", "proj_mobile", "usr_member3"],
    ["pm_8", "proj_design", "usr_manager2"],
    ["pm_9", "proj_design", "usr_member2"],
    ["pm_10", "proj_design", "usr_member1"],
  ].forEach(([id, pid, uid]) => insertPM.run(id, pid, uid, ts));

  // Tasks
  const insertTask = db.prepare(`
    INSERT INTO tasks (id, project_id, title, description, assignee_id, priority, status, due_date, created_by, updated_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedTasks = [
    {
      id: "tsk_1",
      projectId: "proj_v2",
      title: "Implement role-based permission middleware",
      description: "Enforce Admin, Manager, and Member authorization rules across team, project, and task endpoints.",
      assigneeId: "usr_member1",
      priority: "high",
      status: "completed",
      dueDate: dateOffsetYmd(-3),
      createdBy: "usr_manager1",
      updatedBy: "usr_member1",
    },
    {
      id: "tsk_2",
      projectId: "proj_v2",
      title: "Build CSV bulk task import validator",
      description: "Parse uploaded CSV files, validate assignee emails, priorities, and due dates, and surface row-level feedback.",
      assigneeId: "usr_member1",
      priority: "high",
      status: "in_progress",
      dueDate: dateOffsetYmd(1), // Deadline approaching!
      createdBy: "usr_manager1",
      updatedBy: "usr_member1",
    },
    {
      id: "tsk_3",
      projectId: "proj_v2",
      title: "QA regression checklist for Kanban drag & status transitions",
      description: "Verify task status transitions, activity history logging, and instant UI updates across desktop and mobile.",
      assigneeId: "usr_member3",
      priority: "medium",
      status: "pending",
      dueDate: dateOffsetYmd(4),
      createdBy: "usr_manager1",
      updatedBy: "usr_manager1",
    },
    {
      id: "tsk_4",
      projectId: "proj_v2",
      title: "Configure PDF & CSV executive report templates",
      description: "Add project health summary, task distribution, and team member productivity tables to downloadable exports.",
      assigneeId: "usr_admin",
      priority: "medium",
      status: "pending",
      dueDate: dateOffsetYmd(7),
      createdBy: "usr_manager1",
      updatedBy: "usr_manager1",
    },
    {
      id: "tsk_5",
      projectId: "proj_mobile",
      title: "Resolve offline sync conflict handler",
      description: "Ensure last-updated timestamps prevent stale mobile updates from overwriting newer server state.",
      assigneeId: "usr_member1",
      priority: "high",
      status: "in_progress",
      dueDate: dateOffsetYmd(-2), // Overdue!
      createdBy: "usr_manager1",
      updatedBy: "usr_manager1",
    },
    {
      id: "tsk_6",
      projectId: "proj_mobile",
      title: "Benchmark battery usage during background polling",
      description: "Profile background sync intervals on iOS and Android simulators.",
      assigneeId: "usr_member3",
      priority: "low",
      status: "pending",
      dueDate: dateOffsetYmd(-1), // Overdue!
      createdBy: "usr_manager1",
      updatedBy: "usr_manager1",
    },
    {
      id: "tsk_7",
      projectId: "proj_design",
      title: "Finalize color tokens & accessible contrast ratios",
      description: "Audit all status badges, buttons, and charts for WCAG AA compliance.",
      assigneeId: "usr_member2",
      priority: "high",
      status: "completed",
      dueDate: dateOffsetYmd(-10),
      createdBy: "usr_manager2",
      updatedBy: "usr_member2",
    },
    {
      id: "tsk_8",
      projectId: "proj_design",
      title: "Ship interactive onboarding empty states",
      description: "Create clean empty state illustrations and quick-start CTAs for new teams and projects.",
      assigneeId: "usr_member1",
      priority: "medium",
      status: "completed",
      dueDate: dateOffsetYmd(-6),
      createdBy: "usr_manager2",
      updatedBy: "usr_member1",
    },
  ];

  const insertActivity = db.prepare(`
    INSERT INTO task_activities (id, task_id, actor_id, action, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const t of seedTasks) {
    insertTask.run(
      t.id,
      t.projectId,
      t.title,
      t.description,
      t.assigneeId,
      t.priority,
      t.status,
      t.dueDate,
      t.createdBy,
      t.updatedBy,
      ts,
      ts
    );
    insertActivity.run(
      generateId("act"),
      t.id,
      t.createdBy,
      "created",
      `Created task "${t.title}"`,
      ts
    );
    if (t.assigneeId) {
      const assignee = users.find((u) => u.id === t.assigneeId);
      insertActivity.run(
        generateId("act"),
        t.id,
        t.createdBy,
        "assigned",
        `Assigned to ${assignee?.name ?? "member"}`,
        ts
      );
    }
    if (t.status !== "pending") {
      insertActivity.run(
        generateId("act"),
        t.id,
        t.updatedBy,
        "status_changed",
        `Changed status from Pending to ${t.status === "in_progress" ? "In Progress" : "Completed"}`,
        ts
      );
    }
  }

  // Seed comments
  const insertComment = db.prepare(`
    INSERT INTO task_comments (id, task_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertComment.run(
    "cmt_1",
    "tsk_2",
    "usr_manager1",
    "Hey @Alex Rivera, make sure invalid rows clearly report which column failed so managers can fix their CSV quickly.",
    ts
  );
  insertActivity.run(
    generateId("act"),
    "tsk_2",
    "usr_manager1",
    "commented",
    "Added a comment on the task",
    ts
  );
  insertComment.run(
    "cmt_2",
    "tsk_2",
    "usr_member1",
    "On it! The preview table will highlight valid vs. invalid rows before confirming import.",
    ts
  );
  insertActivity.run(
    generateId("act"),
    "tsk_2",
    "usr_member1",
    "commented",
    "Added a comment on the task",
    ts
  );

  // Seed initial notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, link, is_read, dedupe_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    "ntf_1",
    "usr_member1",
    "task_mention",
    "Mentioned in task discussion",
    'Marcus Chen mentioned you in "Build CSV bulk task import validator"',
    "/tasks/tsk_2",
    0,
    null,
    ts
  );
  insertNotif.run(
    "ntf_2",
    "usr_member1",
    "task_assigned",
    "New task assigned",
    'You were assigned "Resolve offline sync conflict handler" in Mobile Sync & Offline Queue',
    "/tasks/tsk_5",
    0,
    null,
    ts
  );
  insertNotif.run(
    "ntf_3",
    "usr_member3",
    "team_invitation",
    "Team invitation received",
    'Priya Nair invited you to join "Product Design & Growth"',
    "/teams",
    0,
    null,
    ts
  );
  insertNotif.run(
    "ntf_4",
    "usr_manager1",
    "task_comment",
    "New comment on task",
    'Alex Rivera commented on "Build CSV bulk task import validator"',
    "/tasks/tsk_2",
    0,
    null,
    ts
  );
  insertNotif.run(
    "ntf_5",
    "usr_admin",
    "project_assigned",
    "Assigned to project",
    'You were added to "TeamFlow 2.0 API & Workspace Engine"',
    "/projects/proj_v2",
    0,
    null,
    ts
  );
}

export function mapUserRow(row: Record<string, unknown>): SafeUser {
  let prefs: UserPreferences = {
    emailNotifications: true,
    deadlineReminders: true,
    defaultTaskView: "kanban",
  };
  try {
    const parsed = JSON.parse(String(row.preferences_json || "{}"));
    prefs = {
      emailNotifications:
        typeof parsed.emailNotifications === "boolean"
          ? parsed.emailNotifications
          : true,
      deadlineReminders:
        typeof parsed.deadlineReminders === "boolean"
          ? parsed.deadlineReminders
          : true,
      defaultTaskView:
        parsed.defaultTaskView === "list" ? "list" : "kanban",
    };
  } catch {
    // use defaults
  }

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as UserRole,
    jobTitle: String(row.job_title || ""),
    bio: String(row.bio || ""),
    avatarColor: String(row.avatar_color || "#4F46E5"),
    preferences: prefs,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}
