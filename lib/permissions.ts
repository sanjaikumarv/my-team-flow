import type { DatabaseSync } from "node:sqlite";
import type { SafeUser, TeamRole } from "./types";
import { mapUserRow } from "./db";

export function getUserById(db: DatabaseSync, userId: string): SafeUser | null {
  const row = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  return row ? mapUserRow(row) : null;
}

export function getTeamRole(
  db: DatabaseSync,
  teamId: string,
  userId: string
): TeamRole | null {
  const row = db
    .prepare(
      "SELECT team_role FROM team_members WHERE team_id = ? AND user_id = ?"
    )
    .get(teamId, userId) as { team_role: TeamRole } | undefined;
  return row?.team_role ?? null;
}

export function canAccessTeam(
  db: DatabaseSync,
  user: SafeUser,
  teamId: string
): boolean {
  if (user.role === "admin") return true;
  return getTeamRole(db, teamId, user.id) !== null;
}

export function canManageTeam(
  db: DatabaseSync,
  user: SafeUser,
  teamId: string
): boolean {
  if (user.role === "admin") return true;
  const teamRole = getTeamRole(db, teamId, user.id);
  return teamRole === "owner" || teamRole === "manager";
}

export function isProjectMember(
  db: DatabaseSync,
  projectId: string,
  userId: string
): boolean {
  const row = db
    .prepare(
      "SELECT 1 as ok FROM project_members WHERE project_id = ? AND user_id = ?"
    )
    .get(projectId, userId) as { ok: number } | undefined;
  return Boolean(row?.ok);
}

export function canAccessProject(
  db: DatabaseSync,
  user: SafeUser,
  projectId: string
): boolean {
  if (user.role === "admin") return true;
  const proj = db
    .prepare("SELECT team_id, manager_id FROM projects WHERE id = ?")
    .get(projectId) as { team_id: string; manager_id: string } | undefined;
  if (!proj) return false;
  if (proj.manager_id === user.id) return true;
  if (isProjectMember(db, projectId, user.id)) return true;
  return getTeamRole(db, proj.team_id, user.id) !== null;
}

export function canManageProject(
  db: DatabaseSync,
  user: SafeUser,
  projectId: string
): boolean {
  if (user.role === "admin") return true;
  const proj = db
    .prepare("SELECT team_id, manager_id FROM projects WHERE id = ?")
    .get(projectId) as { team_id: string; manager_id: string } | undefined;
  if (!proj) return false;
  if (proj.manager_id === user.id) return true;
  const teamRole = getTeamRole(db, proj.team_id, user.id);
  if (teamRole === "owner" || teamRole === "manager") return true;
  return false;
}

export function canCreateProjectInTeam(
  db: DatabaseSync,
  user: SafeUser,
  teamId: string
): boolean {
  if (user.role === "admin") return true;
  const teamRole = getTeamRole(db, teamId, user.id);
  if (teamRole === "owner" || teamRole === "manager") return true;
  return user.role === "manager" && teamRole !== null;
}

export function canEditOrDeleteTask(
  db: DatabaseSync,
  user: SafeUser,
  task: { project_id: string; assignee_id: string | null; created_by: string },
  mode: "status" | "edit" | "delete"
): boolean {
  if (user.role === "admin") return true;
  if (canManageProject(db, user, task.project_id)) return true;
  if (mode === "status") {
    return (
      task.assignee_id === user.id ||
      task.created_by === user.id ||
      canAccessProject(db, user, task.project_id)
    );
  }
  if (mode === "edit") {
    return task.assignee_id === user.id || task.created_by === user.id;
  }
  return task.created_by === user.id;
}
