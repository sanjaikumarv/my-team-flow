"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FolderKanban,
  Plus,
  Upload,
  Calendar,
  ArrowRight,
  Loader2,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import { BulkCsvImportModal } from "@/components/BulkCsvImportModal";
import {
  Avatar,
  EmptyState,
  LoadingState,
  Modal,
  ProgressBar,
  ProjectStatusBadge,
  formatShortDate,
} from "@/components/ui/Primitives";
import type {
  ProjectStatus,
  ProjectView,
  SafeUser,
  TeamView,
} from "@/lib/types";

export default function ProjectsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [teams, setTeams] = useState<TeamView[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create project form
  const [teamId, setTeamId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [expectedCompletionDate, setExpectedCompletionDate] = useState("");
  const [managerId, setManagerId] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [projRes, teamRes, userRes] = await Promise.all([
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/teams", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (projRes.ok) {
        const d = await projRes.json();
        setProjects(d.projects || []);
      }
      if (teamRes.ok) {
        const td = await teamRes.json();
        setTeams(td.teams || []);
      }
      if (userRes.ok) {
        const ud = await userRes.json();
        setUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const creatableTeams = useMemo(() => {
    if (!user) return [];
    if (user.role === "admin") return teams;
    return teams.filter(
      (t) =>
        t.myTeamRole === "owner" ||
        t.myTeamRole === "manager" ||
        user.role === "manager"
    );
  }, [teams, user]);

  const openCreateModal = () => {
    const firstTeam = creatableTeams[0];
    const today = new Date();
    const twoWeeks = new Date();
    twoWeeks.setDate(today.getDate() + 14);
    setTeamId(firstTeam?.id || "");
    setName("");
    setDescription("");
    setStartDate(today.toISOString().slice(0, 10));
    setExpectedCompletionDate(twoWeeks.toISOString().slice(0, 10));
    setManagerId(user?.id || "");
    setStatus("active");
    setMemberIds(user ? [user.id] : []);
    setCreateOpen(true);
  };

  const toggleMember = (uid: string) => {
    setMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          name,
          description,
          startDate,
          expectedCompletionDate,
          managerId,
          status,
          memberIds,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to create project.", "error");
        return;
      }
      showToast(`Project "${d.project.name}" created`);
      setCreateOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !p.description.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (teamFilter !== "all" && p.teamId !== teamFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      return true;
    });
  }, [projects, search, teamFilter, statusFilter]);

  const canBulkImport =
    projects.length > 0 &&
    (user?.role === "admin" ||
      user?.role === "manager" ||
      projects.some((p) => p.managerId === user?.id));

  return (
    <AppShell
      title="Projects"
      subtitle="Plan initiatives, assign project managers, track completion progress, and bulk import tasks."
      actions={
        <div className="flex items-center gap-2">
          {canBulkImport && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Bulk CSV Import
            </button>
          )}
          {creatableTeams.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
          )}
        </div>
      }
    >
      {loading ? (
        <LoadingState label="Loading projects..." />
      ) : (
        <div className="space-y-5">
          {/* Filters */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-3 shadow-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="all">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On Hold</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {filteredProjects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="w-5 h-5" />}
              title="No projects found"
              description={
                creatableTeams.length === 0
                  ? "Join or create a team where you have manager/owner permissions to start a project."
                  : "Create a new project or adjust your filter criteria."
              }
              action={
                creatableTeams.length > 0 ? (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="w-4 h-4" />
                    Create Project
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                        {p.teamName}
                      </span>
                      <ProjectStatusBadge status={p.status} />
                    </div>
                    <h2 className="mt-1.5 text-base font-bold text-slate-900 group-hover:text-indigo-600 transition">
                      {p.name}
                    </h2>
                    <p className="mt-1.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {p.description || "No project description."}
                    </p>
                  </div>

                  <div className="mt-5 space-y-3 pt-4 border-t border-slate-100">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-slate-500">
                          {p.completedTasks}/{p.totalTasks} tasks completed
                          {p.overdueTasks > 0 && (
                            <span className="text-rose-600 font-semibold">
                              {" "}
                              · {p.overdueTasks} overdue
                            </span>
                          )}
                        </span>
                        <span className="font-bold text-slate-900">
                          {p.completionPercentage}%
                        </span>
                      </div>
                      <ProgressBar value={p.completionPercentage} />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatShortDate(p.expectedCompletionDate)}
                      </span>
                      <span>PM: {p.managerName}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex -space-x-2">
                        {p.members.slice(0, 5).map((m) => (
                          <Avatar
                            key={m.userId}
                            name={m.name}
                            color={m.avatarColor}
                            size="xs"
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                        Open Project <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
        description="Assign a project manager, timeline, and team members."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Team
              </label>
              <select
                required
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {creatableTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Project Manager
              </label>
              <select
                required
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Project Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Q1 Customer Onboarding Portal"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, goals, and key deliverables..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expected Completion
              </label>
              <input
                type="date"
                required
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Assign Team Members
            </label>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {users.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={memberIds.includes(u.id)}
                    onChange={() => toggleMember(u.id)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="truncate font-medium text-slate-800">
                    {u.name}
                  </span>
                  <span className="text-slate-400 capitalize">({u.role})</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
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
              Create Project
            </button>
          </div>
        </form>
      </Modal>

      {importOpen && (
        <BulkCsvImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          projects={projects}
          onImported={loadData}
        />
      )}
    </AppShell>
  );
}
