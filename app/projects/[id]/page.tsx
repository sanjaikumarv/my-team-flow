"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import { TaskBoardAndList } from "@/components/TaskBoardAndList";
import { BulkCsvImportModal } from "@/components/BulkCsvImportModal";
import {
  Avatar,
  ConfirmDialog,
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
  TaskView,
} from "@/lib/types";

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading project..." />}>
      <ProjectDetailInner />
    </Suspense>
  );
}

function ProjectDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [project, setProject] = useState<ProjectView | null>(null);
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Edit form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [expectedCompletionDate, setExpectedCompletionDate] = useState("");
  const [managerId, setManagerId] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const loadProject = useCallback(async () => {
    if (!user || !params.id) return;
    try {
      const [projRes, usersRes] = await Promise.all([
        fetch(`/api/projects/${params.id}`, { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (!projRes.ok) {
        const d = await projRes.json();
        setError(d.error || "Project not found.");
        return;
      }
      const d = await projRes.json();
      setProject(d.project);
      setTasks(d.tasks || []);

      setName(d.project.name);
      setDescription(d.project.description);
      setStartDate(d.project.startDate);
      setExpectedCompletionDate(d.project.expectedCompletionDate);
      setManagerId(d.project.managerId);
      setStatus(d.project.status);
      setMemberIds(d.project.members.map((m: { userId: string }) => m.userId));

      if (usersRes.ok) {
        const ud = await usersRes.json();
        setUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, params.id]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const canManage =
    Boolean(user && project) &&
    (user!.role === "admin" ||
      user!.role === "manager" ||
      project!.managerId === user!.id);

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        showToast(d.error || "Failed to update project.", "error");
        return;
      }
      showToast("Project updated");
      setEditOpen(false);
      await loadProject();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json();
        showToast(d.error || "Failed to delete project.", "error");
        return;
      }
      showToast("Project deleted");
      router.push("/projects");
    } finally {
      setSaving(false);
    }
  };

  const toggleMember = (uid: string) => {
    setMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  };

  return (
    <AppShell
      title={project ? project.name : "Project Details"}
      subtitle={project ? `${project.teamName} · PM: ${project.managerName}` : undefined}
      actions={
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Projects
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading project workspace..." />
      ) : error || !project ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
          {error || "Project not found."}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Project Overview Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <ProjectStatusBadge status={project.status} />
                  <Link
                    href={`/teams/${project.teamId}`}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {project.teamName}
                  </Link>
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {project.name}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {project.description || "No description provided."}
                </p>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Bulk CSV Import
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Project
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Timeline
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  {formatShortDate(project.startDate)} →{" "}
                  {formatShortDate(project.expectedCompletionDate)}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Team ({project.members.length})
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {project.members.slice(0, 6).map((m) => (
                    <span
                      key={m.userId}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 pr-2.5 pl-1 py-0.5 text-xs font-medium text-slate-700"
                    >
                      <Avatar
                        name={m.name}
                        color={m.avatarColor}
                        size="xs"
                      />
                      {m.name}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-500">
                    Completion ({project.completedTasks}/{project.totalTasks}{" "}
                    tasks)
                  </span>
                  <span className="font-bold text-indigo-600">
                    {project.completionPercentage}%
                  </span>
                </div>
                <ProgressBar value={project.completionPercentage} />
              </div>
            </div>
          </div>

          {/* Embedded Task Board & List for this Project */}
          <TaskBoardAndList
            tasks={tasks}
            projects={[project]}
            users={users}
            lockedProjectId={project.id}
            defaultView={user?.preferences.defaultTaskView || "kanban"}
            onTasksChanged={loadProject}
          />
        </div>
      )}

      {/* Edit Project Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Project & Members"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Project Manager
              </label>
              <select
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
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Project Members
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
                </label>
              ))}
            </div>
          </div>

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

      {project && importOpen && (
        <BulkCsvImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          projects={[project]}
          initialProjectId={project.id}
          onImported={loadProject}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Project"
        message={`Permanently delete "${project?.name}" and all its tasks? This cannot be undone.`}
        confirmLabel="Delete Project"
        destructive
        loading={saving}
        onConfirm={handleDeleteProject}
        onCancel={() => setDeleteOpen(false)}
      />
    </AppShell>
  );
}
