"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Clock,
  History,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
  User,
  AtSign,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import {
  Avatar,
  ConfirmDialog,
  LoadingState,
  RoleBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  formatRelativeTime,
  formatShortDate,
} from "@/components/ui/Primitives";
import type {
  SafeUser,
  TaskActivityView,
  TaskCommentView,
  TaskPriority,
  TaskStatus,
  TaskView,
} from "@/lib/types";

export default function TaskDetailPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading task..." />}>
      <TaskDetailInner />
    </Suspense>
  );
}

function TaskDetailInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();

  const [task, setTask] = useState<TaskView | null>(null);
  const [comments, setComments] = useState<TaskCommentView[]>([]);
  const [activities, setActivities] = useState<TaskActivityView[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Edit fields
  const [editingInfo, setEditingInfo] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // Comment
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadTask = useCallback(async () => {
    if (!user || !params.id) return;
    try {
      const [taskRes, usersRes] = await Promise.all([
        fetch(`/api/tasks/${params.id}`, { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (!taskRes.ok) {
        const d = await taskRes.json();
        setError(d.error || "Task not found.");
        return;
      }
      const d = await taskRes.json();
      setTask(d.task);
      setTitle(d.task.title);
      setDescription(d.task.description);
      setComments(d.comments || []);
      setActivities(d.activities || []);

      if (usersRes.ok) {
        const ud = await usersRes.json();
        setUsers(ud.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, params.id]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  const updateField = async (patch: Record<string, unknown>) => {
    if (!task) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to update task.", "error");
        return;
      }
      showToast("Task updated");
      await loadTask();
      await refreshUnreadCount();
    } catch {
      showToast("Network error updating task.", "error");
    } finally {
      setSaving(false);
    }
  };

  const saveTitleAndDesc = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateField({ title, description });
    setEditingInfo(false);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: commentText }),
      });
      const d = await res.json();
      if (!res.ok) {
        showToast(d.error || "Failed to post comment.", "error");
        return;
      }
      setCommentText("");
      showToast("Comment added");
      await loadTask();
      await refreshUnreadCount();
    } catch {
      showToast("Network error posting comment.", "error");
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!task) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json();
        showToast(d.error || "Could not delete task.", "error");
        return;
      }
      showToast("Task deleted");
      router.push("/tasks");
    } finally {
      setSaving(false);
    }
  };

  const insertMention = (name: string) => {
    setCommentText((prev) =>
      prev ? `${prev.trimEnd()} @${name} ` : `@${name} `
    );
  };

  return (
    <AppShell
      title={task ? task.title : "Task Details"}
      subtitle={task ? `${task.teamName} · ${task.projectName}` : undefined}
      actions={
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Tasks
        </Link>
      }
    >
      {loading ? (
        <LoadingState label="Loading task details..." />
      ) : error || !task ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
          {error || "Task not found."}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Task Body + Discussion */}
          <div className="lg:col-span-2 space-y-6">
            {/* Task Description & Details Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <TaskStatusBadge status={task.status} />
                  <TaskPriorityBadge priority={task.priority} />
                  {task.isOverdue && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                      Overdue
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingInfo((v) => !v)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {editingInfo ? "Cancel Edit" : "Edit Details"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {editingInfo ? (
                <form onSubmit={saveTitleAndDesc} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Changes
                  </button>
                </form>
              ) : (
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {task.title}
                  </h2>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                    {task.description || "No description provided."}
                  </p>
                </div>
              )}
            </div>

            {/* Comments & Collaboration */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-600" />
                  Task Discussion ({comments.length})
                </h3>
              </div>

              <div className="space-y-4 mb-6">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl">
                    No comments yet. Start the discussion below or @mention a
                    teammate.
                  </p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-4"
                    >
                      <Avatar
                        name={c.userName}
                        color={c.userAvatarColor}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {c.userName}
                          </span>
                          <RoleBadge role={c.userRole} />
                          <span className="text-[11px] text-slate-400">
                            {formatRelativeTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handlePostComment} className="space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <AtSign className="w-3 h-3" /> Quick mention:
                    </span>
                    {users
                      .filter((u) => u.id !== user?.id)
                      .slice(0, 5)
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => insertMention(u.name)}
                          className="rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition"
                        >
                          @{u.name}
                        </button>
                      ))}
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a comment or @mention a teammate to notify them..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={postingComment || !commentText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {postingComment ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Post Comment
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Column: Metadata Controls + Activity History */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Task Properties
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Status
                </label>
                <select
                  value={task.status}
                  disabled={saving}
                  onChange={(e) =>
                    updateField({ status: e.target.value as TaskStatus })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Priority
                </label>
                <select
                  value={task.priority}
                  disabled={saving}
                  onChange={(e) =>
                    updateField({ priority: e.target.value as TaskPriority })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Assigned Member
                </label>
                <select
                  value={task.assigneeId || ""}
                  disabled={saving}
                  onChange={(e) =>
                    updateField({ assigneeId: e.target.value || null })
                  }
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
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={task.dueDate || ""}
                  disabled={saving}
                  onChange={(e) =>
                    updateField({ dueDate: e.target.value || null })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2.5 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <User className="w-3.5 h-3.5" /> Created by
                  </span>
                  <span className="font-semibold text-slate-800">
                    {task.createdByName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Calendar className="w-3.5 h-3.5" /> Project
                  </span>
                  <Link
                    href={`/projects/${task.projectId}`}
                    className="font-semibold text-indigo-600 hover:underline truncate max-w-[150px]"
                  >
                    {task.projectName}
                  </Link>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Clock className="w-3.5 h-3.5" /> Last updated
                  </span>
                  <span className="font-medium text-slate-700 text-right">
                    {task.updatedByName} · {formatRelativeTime(task.updatedAt)}
                  </span>
                </div>
              </div>
            </div>

            {/* Activity History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-4">
                <History className="w-3.5 h-3.5" />
                Activity History ({activities.length})
              </h3>
              <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {activities.map((a) => (
                  <div key={a.id} className="flex items-start gap-2.5 text-xs">
                    <Avatar
                      name={a.actorName}
                      color={a.actorAvatarColor}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-700 leading-snug">
                        <span className="font-semibold text-slate-900">
                          {a.actorName}
                        </span>{" "}
                        {a.details}
                      </p>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(a.createdAt)} ·{" "}
                        {formatShortDate(a.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Task"
        message={`Permanently delete "${task?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Task"
        destructive
        loading={saving}
        onConfirm={handleDeleteTask}
        onCancel={() => setConfirmDelete(false)}
      />
    </AppShell>
  );
}
