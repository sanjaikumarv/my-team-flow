"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Plus,
  Mail,
  Check,
  X,
  ArrowRight,
  FolderKanban,
  Crown,
  Loader2,
  Send,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import {
  Avatar,
  EmptyState,
  LoadingState,
  Modal,
  RoleBadge,
  formatRelativeTime,
} from "@/components/ui/Primitives";
import type { SafeUser, TeamInvitationView, TeamView } from "@/lib/types";

export default function TeamsPage() {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();

  const [teams, setTeams] = useState<TeamView[]>([]);
  const [incoming, setIncoming] = useState<TeamInvitationView[]>([]);
  const [outgoing, setOutgoing] = useState<TeamInvitationView[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTeamId, setInviteTeamId] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "manager">("member");

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [teamsRes, usersRes] = await Promise.all([
        fetch("/api/teams", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (teamsRes.ok) {
        const d = await teamsRes.json();
        setTeams(d.teams || []);
        setIncoming(d.invitations?.incoming || []);
        setOutgoing(d.invitations?.outgoing || []);
      }
      if (usersRes.ok) {
        const ud = await usersRes.json();
        setUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: teamName, description: teamDesc }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to create team.", "error");
        return;
      }
      showToast(`Team "${d.team.name}" created`);
      setCreateOpen(false);
      setTeamName("");
      setTeamDesc("");
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleRespondInvitation = async (
    invId: string,
    action: "accept" | "reject"
  ) => {
    try {
      const res = await fetch(`/api/invitations/${invId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Could not process invitation.", "error");
        return;
      }
      showToast(
        action === "accept" ? "Invitation accepted! Joined team." : "Invitation declined."
      );
      await loadData();
      await refreshUnreadCount();
    } catch {
      showToast("Network error.", "error");
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: inviteTeamId,
          email: inviteEmail,
          proposedRole: inviteRole,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to send invitation.", "error");
        return;
      }
      showToast("Team invitation sent");
      setInviteOpen(false);
      setInviteEmail("");
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const manageableTeams = teams.filter(
    (t) =>
      user?.role === "admin" ||
      t.myTeamRole === "owner" ||
      t.myTeamRole === "manager"
  );

  const pendingIncoming = incoming.filter((i) => i.status === "pending");

  return (
    <AppShell
      title="Teams"
      subtitle="Create teams, invite registered users, accept invitations, and manage ownership."
      actions={
        <div className="flex items-center gap-2">
          {manageableTeams.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setInviteTeamId(manageableTeams[0].id);
                setInviteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Send className="w-3.5 h-3.5" />
              Invite User
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            New Team
          </button>
        </div>
      }
    >
      {loading ? (
        <LoadingState label="Loading teams and invitations..." />
      ) : (
        <div className="space-y-6">
          {/* Incoming Pending Invitations */}
          {pendingIncoming.length > 0 && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-950">
                <Mail className="w-4 h-4 text-indigo-600" />
                Pending Team Invitations ({pendingIncoming.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingIncoming.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-indigo-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {inv.teamName}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Invited by <span className="font-medium">{inv.inviterName}</span> as{" "}
                        <span className="capitalize font-medium">{inv.proposedRole}</span> ·{" "}
                        {formatRelativeTime(inv.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRespondInvitation(inv.id, "reject")}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondInvitation(inv.id, "accept")}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Teams Grid */}
          {teams.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No teams yet"
              description="Create your first team to invite members and organize projects."
              action={
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="w-4 h-4" />
                  Create Team
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {teams.map((team) => (
                <Link
                  key={team.id}
                  href={`/teams/${team.id}`}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition">
                        {team.name}
                      </h2>
                      {team.myTeamRole && <RoleBadge role={team.myTeamRole} />}
                    </div>
                    <p className="mt-2 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {team.description || "No team description provided."}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        Owner: <strong className="text-slate-700">{team.ownerName}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                        {team.projectCount} projects
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-2">
                        {team.members.slice(0, 5).map((m) => (
                          <Avatar
                            key={m.userId}
                            name={m.userName}
                            color={m.avatarColor}
                            size="xs"
                          />
                        ))}
                        {team.members.length > 5 && (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 border border-white">
                            +{team.members.length - 5}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                        Manage <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Sent / Outgoing Invitations Log */}
          {outgoing.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Sent Team Invitations
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-4">Invitee</th>
                      <th className="py-2 pr-4">Team</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Sent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {outgoing.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          {inv.inviteeName}{" "}
                          <span className="text-slate-400">({inv.inviteeEmail})</span>
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">{inv.teamName}</td>
                        <td className="py-2.5 pr-4 capitalize text-slate-600">
                          {inv.proposedRole}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              inv.status === "accepted"
                                ? "bg-emerald-50 text-emerald-700"
                                : inv.status === "rejected"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-400">
                          {formatRelativeTime(inv.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Team Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Team"
        description="Organize members and projects under a dedicated workspace team."
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Team Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g., Customer Success & QA"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              placeholder="What does this team own?"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Team
            </button>
          </div>
        </form>
      </Modal>

      {/* Send Invitation Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Registered User to Team"
        description="Send an invitation to an existing TeamFlow user by their registered email."
      >
        <form onSubmit={handleSendInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Select Team
            </label>
            <select
              value={inviteTeamId}
              onChange={(e) => setInviteTeamId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {manageableTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Registered User Email
            </label>
            <input
              type="email"
              required
              list="registered-users-list"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@teamflow.app"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <datalist id="registered-users-list">
              {users.map((u) => (
                <option key={u.id} value={u.email}>
                  {u.name} ({u.role})
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Team Role
            </label>
            <select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as "member" | "manager")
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
              onClick={() => setInviteOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Send Invitation
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
