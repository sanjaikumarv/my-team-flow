"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Lock,
  Sliders,
  Users,
  FolderKanban,
  CheckSquare,
  Shield,
  Loader2,
  Save,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import {
  Avatar,
  LoadingState,
  ProjectStatusBadge,
  RoleBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  formatShortDate,
} from "@/components/ui/Primitives";
import type {
  ProjectView,
  SafeUser,
  TaskView,
  TeamView,
  UserRole,
} from "@/lib/types";

const AVATAR_CHOICES = [
  "#4F46E5",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#8B5CF6",
  "#EF4444",
];

export default function SettingsPage() {
  const { user } = useAuth();
  return (
    <AppShell
      title="Profile & Settings"
      subtitle="Manage your personal information, password, preferences, and workspace memberships."
    >
      {!user ? (
        <LoadingState label="Loading account settings..." />
      ) : (
        <SettingsContent key={user.id} user={user} />
      )}
    </AppShell>
  );
}

function SettingsContent({ user }: { user: SafeUser }) {
  const { setUser, refreshUser } = useAuth();
  const { showToast } = useToast();

  // Profile fields
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [jobTitle, setJobTitle] = useState(user.jobTitle);
  const [bio, setBio] = useState(user.bio);
  const [avatarColor, setAvatarColor] = useState(user.avatarColor);
  const [emailNotifications, setEmailNotifications] = useState(
    user.preferences.emailNotifications
  );
  const [deadlineReminders, setDeadlineReminders] = useState(
    user.preferences.deadlineReminders
  );
  const [defaultTaskView, setDefaultTaskView] = useState<"list" | "kanban">(
    user.preferences.defaultTaskView
  );

  // Password fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Related workspace context
  const [teams, setTeams] = useState<TeamView[]>([]);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [assignedTasks, setAssignedTasks] = useState<TaskView[]>([]);
  const [allUsers, setAllUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const loadContext = useCallback(async () => {
    try {
      const [tRes, pRes, taskRes, uRes] = await Promise.all([
        fetch("/api/teams", { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/tasks?scope=mine", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (tRes.ok) {
        const td = await tRes.json();
        setTeams(td.teams || []);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects || []);
      }
      if (taskRes.ok) {
        const kd = await taskRes.json();
        setAssignedTasks(kd.tasks || []);
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setAllUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          jobTitle,
          bio,
          avatarColor,
          preferences: {
            emailNotifications,
            deadlineReminders,
            defaultTaskView,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to update profile.", "error");
        return;
      }
      setUser(d.user);
      showToast("Profile and preferences saved");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast("New passwords do not match.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to update password.", "error");
        return;
      }
      showToast("Password changed successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleUpdateUserRole = async (targetUserId: string, role: UserRole) => {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: targetUserId, role }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to update role.", "error");
      return;
    }
    showToast(`Updated ${d.user.name}'s role to ${d.user.role}`);
    await loadContext();
    await refreshUser();
  };

  return loading ? (
    <LoadingState label="Loading account settings..." />
  ) : (
    <div className="space-y-6">
          {/* Top Overview Banner */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Avatar name={user.name} color={avatarColor} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {user.name}
                  </h2>
                  <RoleBadge role={user.role} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {user.email} {user.jobTitle ? `· ${user.jobTitle}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-6 text-center">
              <div>
                <div className="text-lg font-bold text-slate-900">
                  {teams.length}
                </div>
                <div className="text-xs text-slate-500">Teams</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900">
                  {projects.length}
                </div>
                <div className="text-xs text-slate-500">Projects</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900">
                  {assignedTasks.length}
                </div>
                <div className="text-xs text-slate-500">Assigned Tasks</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Personal Info & Account Preferences */}
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <User className="w-4 h-4 text-indigo-600" />
                Personal Information & Preferences
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Job Title
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Avatar Color
                </label>
                <div className="flex items-center gap-2">
                  {AVATAR_CHOICES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`w-7 h-7 rounded-full border-2 transition ${
                        avatarColor === c
                          ? "border-slate-900 scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Select color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-slate-400" />
                  Account Preferences
                </div>

                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>In-app & digest notifications for task updates</span>
                  <input
                    type="checkbox"
                    checked={emailNotifications}
                    onChange={(e) => setEmailNotifications(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                  <span>Automatic approaching deadline & overdue alerts</span>
                  <input
                    type="checkbox"
                    checked={deadlineReminders}
                    onChange={(e) => setDeadlineReminders(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                </label>

                <div className="flex items-center justify-between text-xs text-slate-700">
                  <span>Default Task View</span>
                  <select
                    value={defaultTaskView}
                    onChange={(e) =>
                      setDefaultTaskView(e.target.value as "list" | "kanban")
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white"
                  >
                    <option value="kanban">Kanban Board</option>
                    <option value="list">List Table</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingProfile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Profile & Preferences
                </button>
              </div>
            </form>

            {/* Change Password */}
            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-600" />
                Change Password
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingPassword && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Update Password
                </button>
              </div>
            </form>
          </div>

          {/* Memberships, Projects, and Assigned Tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
                <Users className="w-4 h-4 text-indigo-600" />
                My Team Memberships ({teams.length})
              </h3>
              <div className="space-y-2.5">
                {teams.length === 0 ? (
                  <p className="text-xs text-slate-500">No teams joined yet.</p>
                ) : (
                  teams.map((t) => (
                    <Link
                      key={t.id}
                      href={`/teams/${t.id}`}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:border-indigo-200 transition"
                    >
                      <span className="text-xs font-semibold text-slate-900">
                        {t.name}
                      </span>
                      {t.myTeamRole && <RoleBadge role={t.myTeamRole} />}
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
                <FolderKanban className="w-4 h-4 text-sky-600" />
                My Project Assignments ({projects.length})
              </h3>
              <div className="space-y-2.5">
                {projects.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No project assignments yet.
                  </p>
                ) : (
                  projects.map((p) => (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:border-indigo-200 transition"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.completionPercentage}% complete
                        </div>
                      </div>
                      <ProjectStatusBadge status={p.status} />
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-3">
                <CheckSquare className="w-4 h-4 text-emerald-600" />
                My Assigned Tasks ({assignedTasks.length})
              </h3>
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {assignedTasks.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No tasks currently assigned to you.
                  </p>
                ) : (
                  assignedTasks.map((t) => (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="block rounded-xl border border-slate-100 p-3 hover:border-indigo-200 transition"
                    >
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {t.title}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <TaskStatusBadge status={t.status} />
                          <TaskPriorityBadge priority={t.priority} />
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatShortDate(t.dueDate)}
                        </span>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Admin-only User Role Management */}
          {user.role === "admin" && (
            <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                <Shield className="w-4 h-4 text-indigo-600" />
                Admin Control: User & Role Management ({allUsers.length} users)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-4">User</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Job Title</th>
                      <th className="py-2 pr-4">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-4">
                          <div className="flex items-center gap-2">
                            <Avatar
                              name={u.name}
                              color={u.avatarColor}
                              size="xs"
                            />
                            <span className="font-semibold text-slate-900">
                              {u.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">{u.email}</td>
                        <td className="py-2.5 pr-4 text-slate-500">
                          {u.jobTitle || "—"}
                        </td>
                        <td className="py-2.5 pr-4">
                          <select
                            value={u.role}
                            disabled={u.id === user.id}
                            onChange={(e) =>
                              handleUpdateUserRole(
                                u.id,
                                e.target.value as UserRole
                              )
                            }
                            aria-label={`Change role for ${u.name}`}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs bg-white disabled:opacity-60"
                          >
                            <option value="admin">Admin</option>
                            <option value="manager">Manager</option>
                            <option value="member">Member</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      );
}
