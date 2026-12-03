"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Crown,
  FolderKanban,
  Loader2,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import {
  Avatar,
  ConfirmDialog,
  LoadingState,
  Modal,
  ProgressBar,
  ProjectStatusBadge,
  RoleBadge,
  formatShortDate,
} from "@/components/ui/Primitives";
import type { ProjectView, SafeUser, TeamView } from "@/lib/types";

export default function TeamDetailPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading team..." />}>
      <TeamDetailInner />
    </Suspense>
  );
}

function TeamDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [team, setTeam] = useState<TeamView | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [allUsers, setAllUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Edit team modal
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editOwnerId, setEditOwnerId] = useState("");

  // Add / invite member
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<"member" | "manager">("member");
  const [addMode, setAddMode] = useState<"invite" | "direct">("invite");

  // Delete confirmations
  const [deleteTeamConfirm, setDeleteTeamConfirm] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{
    userId: string;
    name: string;
  } | null>(null);

  const loadTeam = useCallback(async () => {
    if (!user || !params.id) return;
    try {
      const [teamRes, usersRes] = await Promise.all([
        fetch(`/api/teams/${params.id}`, { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (!teamRes.ok) {
        const d = await teamRes.json();
        setError(d.error || "Team not found.");
        return;
      }
      const d = await teamRes.json();
      setTeam(d.team);
      setProjects(d.projects || []);
      setEditName(d.team.name);
      setEditDesc(d.team.description);
      setEditOwnerId(d.team.ownerId);

      if (usersRes.ok) {
        const ud = await usersRes.json();
        setAllUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, params.id]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const canManage =
    Boolean(user && team) &&
    (user!.role === "admin" ||
      team!.myTeamRole === "owner" ||
      team!.myTeamRole === "manager");

  const canTransferOrDelete =
    Boolean(user && team) &&
    (user!.role === "admin" || team!.ownerId === user!.id);

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!team) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/teams/${team.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          description: editDesc,
          ownerId: editOwnerId,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to update team.", "error");
        return;
      }
      showToast("Team updated");
      setEditOpen(false);
      await loadTeam();
    } finally {
      setSaving(false);
    }
  };

  const handleAddOrInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!team || !selectedUserId) return;
    setSaving(true);
    try {
      if (addMode === "invite") {
        const res = await fetch("/api/invitations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamId: team.id,
            userId: selectedUserId,
            proposedRole: selectedRole,
          }),
        });
        const d = await res.json();
        if (!res.ok) {
          showToast(d.error || "Failed to send invitation.", "error");
          return;
        }
        showToast("Team invitation sent");
      } else {
        const res = await fetch(`/api/teams/${team.id}/members`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: selectedUserId,
            teamRole: selectedRole,
          }),
        });
        const d = await res.json();
        if (!res.ok) {
          showToast(d.error || "Failed to add member.", "error");
          return;
        }
        showToast("Member added to team");
      }
      setAddMemberOpen(false);
      setSelectedUserId("");
      await loadTeam();
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (
    memberUserId: string,
    nextRole: "member" | "manager"
  ) => {
    if (!team) return;
    const res = await fetch(`/api/teams/${team.id}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: memberUserId, teamRole: nextRole }),
    });
    const d = await res.json();
    if (!res.ok) {
      showToast(d.error || "Failed to change role.", "error");
      return;
    }
    showToast("Member role updated");
    await loadTeam();
  };

  const handleRemoveMember = async () => {
    if (!team || !removeMemberTarget) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/teams/${team.id}/members?userId=${encodeURIComponent(
          removeMemberTarget.userId
        )}`,
        { method: "DELETE" }
      );
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to remove member.", "error");
        return;
      }
      showToast(`Removed ${removeMemberTarget.name} from team`);
      setRemoveMemberTarget(null);
      await loadTeam();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!team) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/teams/${team.id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json();
        showToast(d.error || "Failed to delete team.", "error");
        return;
      }
      showToast("Team deleted");
      router.push("/teams");
    } finally {
      setSaving(false);
    }
  };

  const memberIds = new Set(team?.members.map((m) => m.userId) ?? []);
  const nonMembers = allUsers.filter((u) => !memberIds.has(u.id));

  return (
    <AppShell
      title={team ? team.name : "Team Details"}
      subtitle={team ? team.description || "Team workspace and members" : undefined}
      actions={
        <Link
          href="/teams"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Teams
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading team details..." />
      ) : error || !team ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
          {error || "Team not found."}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Team Summary Header Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  {team.name}
                </h2>
                {team.myTeamRole && <RoleBadge role={team.myTeamRole} />}
              </div>
              <p className="text-sm text-slate-600 max-w-2xl">
                {team.description || "No description provided."}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-500" />
                  Owner: <strong className="text-slate-800">{team.ownerName}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {team.memberCount} members
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                  {team.projectCount} projects
                </span>
              </div>
            </div>

            {canManage && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUserId(nonMembers[0]?.id || "");
                    setAddMemberOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Invite / Add Member
                </button>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Team Settings
                </button>
                {canTransferOrDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTeamConfirm(true)}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Team Members List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Team Members ({team.members.length})
                </h3>
              </div>

              <div className="divide-y divide-slate-100">
                {team.members.map((m) => (
                  <div
                    key={m.userId}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={m.userName}
                        color={m.avatarColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {m.userName}
                          </span>
                          <RoleBadge role={m.teamRole} />
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {m.userEmail} {m.jobTitle ? `· ${m.jobTitle}` : ""}
                        </div>
                      </div>
                    </div>

                    {canManage && m.teamRole !== "owner" && (
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={m.teamRole}
                          onChange={(e) =>
                            handleRoleChange(
                              m.userId,
                              e.target.value as "member" | "manager"
                            )
                          }
                          aria-label={`Change team role for ${m.userName}`}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                        >
                          <option value="member">Member</option>
                          <option value="manager">Manager</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setRemoveMemberTarget({
                              userId: m.userId,
                              name: m.userName,
                            })
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove from team"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Team Projects */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Team Projects ({projects.length})
                </h3>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Manage Projects
                </Link>
              </div>

              {projects.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No projects created in this team yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {projects.map((p) => (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="block rounded-xl border border-slate-100 p-4 hover:border-indigo-200 hover:bg-slate-50/70 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            PM: {p.managerName} · Due{" "}
                            {formatShortDate(p.expectedCompletionDate)}
                          </div>
                        </div>
                        <ProjectStatusBadge status={p.status} />
                      </div>
                      <div className="mt-3 space-y-1">
                        <div className="flex justify-between text-xs text-slate-500">
                          <span>
                            {p.completedTasks}/{p.totalTasks} tasks
                          </span>
                          <span className="font-semibold text-slate-800">
                            {p.completionPercentage}%
                          </span>
                        </div>
                        <ProgressBar value={p.completionPercentage} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Team & Ownership Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Team Settings & Ownership"
      >
        <form onSubmit={handleSaveTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Team Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>
          {canTransferOrDelete && team && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Team Owner
              </label>
              <select
                value={editOwnerId}
                onChange={(e) => setEditOwnerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {team.members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.userName} ({m.teamRole})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Invite / Direct Add Member Modal */}
      <Modal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Add or Invite Team Member"
      >
        {nonMembers.length === 0 ? (
          <p className="text-sm text-slate-600">
            All registered users are already members of this team.
          </p>
        ) : (
          <form onSubmit={handleAddOrInvite} className="space-y-4">
            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setAddMode("invite")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                  addMode === "invite"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Send Invitation
              </button>
              <button
                type="button"
                onClick={() => setAddMode("direct")}
                className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                  addMode === "direct"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600"
                }`}
              >
                Add Directly
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Registered User
              </label>
              <select
                required
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {nonMembers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Team Role
              </label>
              <select
                value={selectedRole}
                onChange={(e) =>
                  setSelectedRole(e.target.value as "member" | "manager")
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="member">Member</option>
                <option value="manager">Manager</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddMemberOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {addMode === "invite" ? "Send Invitation" : "Add Member"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        title="Remove Team Member"
        message={`Remove ${removeMemberTarget?.name} from ${team?.name}?`}
        confirmLabel="Remove Member"
        destructive
        loading={saving}
        onConfirm={handleRemoveMember}
        onCancel={() => setRemoveMemberTarget(null)}
      />

      <ConfirmDialog
        open={deleteTeamConfirm}
        title="Delete Team"
        message={`Delete "${team?.name}" and all its projects and tasks? This cannot be undone.`}
        confirmLabel="Delete Team"
        destructive
        loading={saving}
        onConfirm={handleDeleteTeam}
        onCancel={() => setDeleteTeamConfirm(false)}
      />
    </AppShell>
  );
}
