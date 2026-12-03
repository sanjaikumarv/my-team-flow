"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  LayoutGrid,
  List,
  Plus,
  Search,
  MessageSquare,
  Calendar,
  ArrowUpDown,
  Pencil,
  Trash2,
  ArrowRight,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type {
  ProjectView,
  SafeUser,
  TaskPriority,
  TaskStatus,
  TaskView,
} from "@/lib/types";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  Modal,
  TaskPriorityBadge,
  formatShortDate,
} from "./ui/Primitives";

const STATUS_COLUMNS: { key: TaskStatus; label: string; accent: string }[] = [
  { key: "pending", label: "Pending", accent: "border-t-amber-400" },
  { key: "in_progress", label: "In Progress", accent: "border-t-sky-500" },
  { key: "completed", label: "Completed", accent: "border-t-emerald-500" },
];

type SortKey = "updated" | "dueDate" | "priority" | "title";
type DueFilter = "all" | "overdue" | "today" | "week" | "none";

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export function TaskBoardAndList({
  tasks,
  projects,
  users,
  lockedProjectId,
  defaultView = "kanban",
  showScopeToggle = false,
  scope = "all",
  onScopeChange,
  onTasksChanged,
}: {
  tasks: TaskView[];
  projects: ProjectView[];
  users: SafeUser[];
  lockedProjectId?: string;
  defaultView?: "list" | "kanban";
  showScopeToggle?: boolean;
  scope?: "mine" | "all";
  onScopeChange?: (s: "mine" | "all") => void;
  onTasksChanged: () => Promise<void> | void;
}) {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<"list" | "kanban">(defaultView);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>(
    lockedProjectId || "all"
  );
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [dueFilter, setDueFilter] = useState<DueFilter>("all");
  const [sortBy, setSortBy] = useState<SortKey>("updated");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskView | null>(null);
  const [saving, setSaving] = useState(false);

  // Task form fields
  const [formProjectId, setFormProjectId] = useState(
    lockedProjectId || projects[0]?.id || ""
  );
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formAssigneeId, setFormAssigneeId] = useState("");
  const [formPriority, setFormPriority] = useState<TaskPriority>("medium");
  const [formStatus, setFormStatus] = useState<TaskStatus>("pending");
  const [formDueDate, setFormDueDate] = useState("");

  const openCreateModal = (initialStatus: TaskStatus = "pending") => {
    setEditingTask(null);
    setFormProjectId(lockedProjectId || projects[0]?.id || "");
    setFormTitle("");
    setFormDescription("");
    setFormAssigneeId("");
    setFormPriority("medium");
    setFormStatus(initialStatus);
    setFormDueDate("");
    setModalOpen(true);
  };

  const openEditModal = (t: TaskView) => {
    setEditingTask(t);
    setFormProjectId(t.projectId);
    setFormTitle(t.title);
    setFormDescription(t.description);
    setFormAssigneeId(t.assigneeId || "");
    setFormPriority(t.priority);
    setFormStatus(t.status);
    setFormDueDate(t.dueDate || "");
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formProjectId) {
      showToast("Please select a project first.", "error");
      return;
    }
    setSaving(true);
    try {
      const endpoint = editingTask
        ? `/api/tasks/${editingTask.id}`
        : "/api/tasks";
      const method = editingTask ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: formProjectId,
          title: formTitle,
          description: formDescription,
          assigneeId: formAssigneeId || null,
          priority: formPriority,
          status: formStatus,
          dueDate: formDueDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to save task.", "error");
        return;
      }
      showToast(editingTask ? "Task updated" : "Task created");
      setModalOpen(false);
      await onTasksChanged();
      await refreshUnreadCount();
    } catch {
      showToast("Network error saving task.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not update task status.", "error");
        return;
      }
      showToast("Task status updated");
      await onTasksChanged();
      await refreshUnreadCount();
    } catch {
      showToast("Network error updating status.", "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to delete task.", "error");
        return;
      }
      showToast("Task deleted");
      setDeleteTarget(null);
      await onTasksChanged();
    } catch {
      showToast("Network error deleting task.", "error");
    } finally {
      setSaving(false);
    }
  };

  const filteredTasks = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const weekEndDate = new Date();
    weekEndDate.setDate(weekEndDate.getDate() + 7);
    const weekEnd = weekEndDate.toISOString().slice(0, 10);

    return tasks
      .filter((t) => {
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const match =
            t.title.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.projectName.toLowerCase().includes(q);
          if (!match) return false;
        }
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
        if (priorityFilter !== "all" && t.priority !== priorityFilter)
          return false;
        if (
          !lockedProjectId &&
          projectFilter !== "all" &&
          t.projectId !== projectFilter
        )
          return false;
        if (assigneeFilter !== "all") {
          if (assigneeFilter === "unassigned" && t.assigneeId !== null)
            return false;
          if (
            assigneeFilter !== "unassigned" &&
            t.assigneeId !== assigneeFilter
          )
            return false;
        }
        if (dueFilter === "overdue" && !t.isOverdue) return false;
        if (dueFilter === "today" && t.dueDate !== today) return false;
        if (
          dueFilter === "week" &&
          (!t.dueDate || t.dueDate < today || t.dueDate > weekEnd)
        )
          return false;
        if (dueFilter === "none" && t.dueDate) return false;
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortBy === "updated") {
          cmp = a.updatedAt.localeCompare(b.updatedAt);
        } else if (sortBy === "dueDate") {
          const da = a.dueDate || "9999-12-31";
          const db = b.dueDate || "9999-12-31";
          cmp = da.localeCompare(db);
        } else if (sortBy === "priority") {
          cmp = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
        } else {
          cmp = a.title.localeCompare(b.title);
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [
    tasks,
    search,
    statusFilter,
    priorityFilter,
    projectFilter,
    lockedProjectId,
    assigneeFilter,
    dueFilter,
    sortBy,
    sortDir,
  ]);

  const canModifyTask = (t: TaskView) => {
    if (!user) return false;
    if (user.role === "admin" || user.role === "manager") return true;
    return t.createdBy === user.id || t.assigneeId === user.id;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {showScopeToggle && onScopeChange && (
              <div className="flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onScopeChange("mine")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    scope === "mine"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Assigned to Me
                </button>
                <button
                  type="button"
                  onClick={() => onScopeChange("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    scope === "all"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All Accessible Tasks
                </button>
              </div>
            )}

            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "kanban"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={projects.length === 0}
            onClick={() => openCreateModal("pending")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks by title or description..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
            aria-label="Filter by priority"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>

          {!lockedProjectId && (
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
              aria-label="Filter by project"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
            aria-label="Filter by assignee"
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={dueFilter}
              onChange={(e) => setDueFilter(e.target.value as DueFilter)}
              className="flex-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
              aria-label="Filter by due date"
            >
              <option value="all">Any Due Date</option>
              <option value="overdue">Overdue</option>
              <option value="today">Due Today</option>
              <option value="week">Due This Week</option>
              <option value="none">No Due Date</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (sortBy === "updated") setSortBy("dueDate");
                else if (sortBy === "dueDate") setSortBy("priority");
                else if (sortBy === "priority") setSortBy("title");
                else setSortBy("updated");
              }}
              title="Cycle sort field"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="capitalize">
                {sortBy === "dueDate" ? "Due" : sortBy}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
              title="Toggle sort direction"
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {sortDir === "asc" ? "↑" : "↓"}
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<AlertCircle className="w-5 h-5" />}
          title="No tasks match your filters"
          description={
            projects.length === 0
              ? "Join or create a project first before creating tasks."
              : "Try adjusting your search or filter criteria, or create a new task."
          }
          action={
            projects.length > 0 ? (
              <button
                type="button"
                onClick={() => openCreateModal("pending")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="w-4 h-4" />
                Create Task
              </button>
            ) : undefined
          }
        />
      ) : viewMode === "kanban" ? (
        /* KANBAN VIEW */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingId) {
                    const dragged = tasks.find((x) => x.id === draggingId);
                    if (dragged && dragged.status !== col.key) {
                      handleStatusChange(draggingId, col.key);
                    }
                    setDraggingId(null);
                  }
                }}
                className={`rounded-2xl border border-slate-200 border-t-4 ${col.accent} bg-slate-100/60 p-3 flex flex-col min-h-[420px]`}
              >
                <div className="flex items-center justify-between px-1 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {col.label}
                    </span>
                    <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={projects.length === 0}
                    onClick={() => openCreateModal(col.key)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 transition"
                    title={`Add ${col.label} task`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5 flex-1">
                  {colTasks.map((t) => {
                    const nextStatus: TaskStatus =
                      t.status === "pending"
                        ? "in_progress"
                        : t.status === "in_progress"
                        ? "completed"
                        : "pending";
                    const nextLabel =
                      nextStatus === "in_progress"
                        ? "Start"
                        : nextStatus === "completed"
                        ? "Complete"
                        : "Reopen";

                    return (
                      <div
                        key={t.id}
                        draggable
                        onDragStart={() => setDraggingId(t.id)}
                        onDragEnd={() => setDraggingId(null)}
                        className={`rounded-xl border bg-white p-3.5 shadow-xs hover:shadow-md transition cursor-grab active:cursor-grabbing ${
                          t.isOverdue
                            ? "border-rose-200 ring-1 ring-rose-100"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <TaskPriorityBadge priority={t.priority} />
                          <div className="flex items-center gap-1">
                            {canModifyTask(t) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(t)}
                                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  title="Edit task"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(t)}
                                  className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Delete task"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <Link
                          href={`/tasks/${t.id}`}
                          className="mt-2 block text-sm font-semibold text-slate-900 hover:text-indigo-600 line-clamp-2"
                        >
                          {t.title}
                        </Link>
                        {!lockedProjectId && (
                          <Link
                            href={`/projects/${t.projectId}`}
                            className="mt-1 inline-block text-[11px] font-medium text-indigo-600 hover:underline"
                          >
                            {t.projectName}
                          </Link>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-1.5">
                            {t.assigneeName ? (
                              <>
                                <Avatar
                                  name={t.assigneeName}
                                  color={t.assigneeAvatarColor || "#4F46E5"}
                                  size="xs"
                                />
                                <span className="truncate max-w-[100px]">
                                  {t.assigneeName}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-400 italic">
                                Unassigned
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {t.commentCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <MessageSquare className="w-3 h-3" />
                                {t.commentCount}
                              </span>
                            )}
                            {t.dueDate && (
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  t.isOverdue
                                    ? "text-rose-600"
                                    : "text-slate-500"
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                {formatShortDate(t.dueDate)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleStatusChange(t.id, nextStatus)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition"
                          >
                            {nextLabel}
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <Link
                            href={`/tasks/${t.id}`}
                            className="text-[11px] font-medium text-slate-500 hover:text-indigo-600"
                          >
                            Details
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  {!lockedProjectId && <th className="px-4 py-3">Project</th>}
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600 block"
                      >
                        {t.title}
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                        <span>by {t.createdByName}</span>
                        {t.commentCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            · <MessageSquare className="w-3 h-3" />{" "}
                            {t.commentCount}
                          </span>
                        )}
                      </div>
                    </td>
                    {!lockedProjectId && (
                      <td className="px-4 py-3 text-xs">
                        <Link
                          href={`/projects/${t.projectId}`}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          {t.projectName}
                        </Link>
                      </td>
                    )}
                    <td className="px-4 py-3">
                      {t.assigneeName ? (
                        <div className="flex items-center gap-2">
                          <Avatar
                            name={t.assigneeName}
                            color={t.assigneeAvatarColor || "#4F46E5"}
                            size="xs"
                          />
                          <span className="text-xs font-medium text-slate-700">
                            {t.assigneeName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <TaskPriorityBadge priority={t.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={t.status}
                        onChange={(e) =>
                          handleStatusChange(t.id, e.target.value as TaskStatus)
                        }
                        aria-label={`Change status for ${t.title}`}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={
                          t.isOverdue
                            ? "font-semibold text-rose-600"
                            : "text-slate-600"
                        }
                      >
                        {formatShortDate(t.dueDate)}
                        {t.isOverdue && " (Overdue)"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/tasks/${t.id}`}
                          className="rounded-lg px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                        >
                          Open
                        </Link>
                        {canModifyTask(t) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(t)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(t)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? "Edit Task" : "Create New Task"}
        description="Assign responsibilities, set priority, and track delivery deadlines."
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          {!lockedProjectId && !editingTask && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Project
              </label>
              <select
                required
                value={formProjectId}
                onChange={(e) => setFormProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.teamName})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Task Title
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g., Implement OAuth token refresh"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Describe acceptance criteria, links, or notes..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assign To
              </label>
              <select
                value={formAssigneeId}
                onChange={(e) => setFormAssigneeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={formDueDate}
                onChange={(e) => setFormDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Priority
              </label>
              <select
                value={formPriority}
                onChange={(e) =>
                  setFormPriority(e.target.value as TaskPriority)
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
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
              {editingTask ? "Save Changes" : "Create Task"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Task"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? Comments and activity history will also be removed.`}
        confirmLabel="Delete Task"
        destructive
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
