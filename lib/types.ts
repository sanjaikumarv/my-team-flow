export type UserRole = "admin" | "manager" | "member";
export type TeamRole = "owner" | "manager" | "member";
export type InvitationStatus = "pending" | "accepted" | "rejected";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";
export type TaskPriority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "in_progress" | "completed";

export type TaskActivityAction =
  | "created"
  | "assigned"
  | "status_changed"
  | "priority_changed"
  | "due_date_changed"
  | "updated"
  | "commented";

export type NotificationType =
  | "task_assigned"
  | "task_comment"
  | "task_mention"
  | "team_invitation"
  | "project_assigned"
  | "deadline_approaching"
  | "task_overdue"
  | "project_update"
  | "task_update";

export interface UserPreferences {
  emailNotifications: boolean;
  deadlineReminders: boolean;
  defaultTaskView: "list" | "kanban";
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  jobTitle: string;
  bio: string;
  avatarColor: string;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMemberView {
  id: string;
  teamId: string;
  userId: string;
  teamRole: TeamRole;
  joinedAt: string;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  jobTitle: string;
  avatarColor: string;
}

export interface TeamView {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  projectCount: number;
  myTeamRole: TeamRole | null;
  members: TeamMemberView[];
}

export interface TeamInvitationView {
  id: string;
  teamId: string;
  teamName: string;
  inviterId: string;
  inviterName: string;
  inviteeId: string;
  inviteeName: string;
  inviteeEmail: string;
  proposedRole: "manager" | "member";
  status: InvitationStatus;
  createdAt: string;
  respondedAt: string | null;
}

export interface ProjectMemberView {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  jobTitle: string;
  avatarColor: string;
  addedAt: string;
}

export interface ProjectView {
  id: string;
  teamId: string;
  teamName: string;
  name: string;
  description: string;
  startDate: string;
  expectedCompletionDate: string;
  managerId: string;
  managerName: string;
  status: ProjectStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  completionPercentage: number;
  members: ProjectMemberView[];
}

export interface TaskView {
  id: string;
  projectId: string;
  projectName: string;
  teamId: string;
  teamName: string;
  title: string;
  description: string;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeEmail: string | null;
  assigneeAvatarColor: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  createdBy: string;
  createdByName: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  commentCount: number;
  isOverdue: boolean;
}

export interface TaskCommentView {
  id: string;
  taskId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  userAvatarColor: string;
  content: string;
  createdAt: string;
}

export interface TaskActivityView {
  id: string;
  taskId: string;
  actorId: string;
  actorName: string;
  actorAvatarColor: string;
  action: TaskActivityAction;
  details: string;
  createdAt: string;
}

export interface NotificationView {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardData {
  stats: {
    totalProjects: number;
    totalTasks: number;
    pendingTasks: number;
    inProgressTasks: number;
    completedTasks: number;
    overdueTasks: number;
    overallCompletion: number;
  };
  recentProjects: ProjectView[];
  recentTasks: TaskView[];
  unreadNotifications: number;
  pendingInvitations: number;
}

export interface CsvPreviewRow {
  rowNumber: number;
  title: string;
  description: string;
  assigneeEmail: string;
  priority: string;
  status: string;
  dueDate: string;
  valid: boolean;
  errors: string[];
  resolvedAssigneeId?: string | null;
  resolvedAssigneeName?: string | null;
  normalizedPriority?: TaskPriority;
  normalizedStatus?: TaskStatus;
}

export interface CsvImportResult {
  importedCount: number;
  failedCount: number;
  importedTasks: TaskView[];
  failedRows: {
    rowNumber: number;
    title: string;
    reason: string;
  }[];
}

export interface ReportsData {
  projectReport: {
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
    delayedProjects: number;
    overallProgress: number;
    projects: ProjectView[];
  };
  taskReport: {
    totalTasks: number;
    pendingTasks: number;
    inProgressTasks: number;
    completedTasks: number;
    overdueTasks: number;
    completionRate: number;
    byPriority: {
      low: number;
      medium: number;
      high: number;
    };
  };
  teamPerformance: {
    userId: string;
    userName: string;
    userEmail: string;
    role: UserRole;
    avatarColor: string;
    assignedTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    productivityRate: number;
  }[];
}
