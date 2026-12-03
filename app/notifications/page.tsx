"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Check,
  ArrowRight,
  Clock,
  AlertTriangle,
  MessageSquare,
  Users,
  FolderKanban,
  CheckSquare,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import {
  EmptyState,
  LoadingState,
  formatRelativeTime,
} from "@/components/ui/Primitives";
import type { NotificationType, NotificationView } from "@/lib/types";

function notifIcon(type: NotificationType) {
  switch (type) {
    case "task_overdue":
      return <AlertTriangle className="w-4 h-4 text-rose-600" />;
    case "deadline_approaching":
      return <Clock className="w-4 h-4 text-amber-600" />;
    case "task_comment":
    case "task_mention":
      return <MessageSquare className="w-4 h-4 text-indigo-600" />;
    case "team_invitation":
      return <Users className="w-4 h-4 text-sky-600" />;
    case "project_assigned":
    case "project_update":
      return <FolderKanban className="w-4 h-4 text-violet-600" />;
    default:
      return <CheckSquare className="w-4 h-4 text-emerald-600" />;
  }
}

export default function NotificationsPage() {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationView[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setNotifications(d.notifications || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markOneRead = async (id: string) => {
    await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    await refreshUnreadCount();
  };

  const markAllRead = async () => {
    const res = await fetch("/api/notifications", { method: "PATCH" });
    if (res.ok) {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await refreshUnreadCount();
      showToast("All notifications marked as read");
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const displayed =
    filter === "unread"
      ? notifications.filter((n) => !n.isRead)
      : notifications;

  return (
    <AppShell
      title="Notifications"
      subtitle="Stay updated on task assignments, mentions, invitations, and approaching deadlines."
      actions={
        unreadCount > 0 ? (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read ({unreadCount})
          </button>
        ) : undefined
      }
    >
      {loading ? (
        <LoadingState label="Loading notifications..." />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === "all"
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === "unread"
                  ? "bg-indigo-600 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {displayed.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-5 h-5" />}
              title={
                filter === "unread"
                  ? "All caught up!"
                  : "No notifications yet"
              }
              description="When you receive task assignments, comments, mentions, or team invitations, they will appear here."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-xs">
              {displayed.map((n) => (
                <div
                  key={n.id}
                  className={`flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 p-4 transition ${
                    !n.isRead ? "bg-indigo-50/40" : "bg-white hover:bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="rounded-xl bg-white border border-slate-200 p-2 shrink-0 mt-0.5">
                      {notifIcon(n.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!n.isRead && (
                          <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                        )}
                        <span className="text-sm font-semibold text-slate-900">
                          {n.title}
                        </span>
                        <span className="text-xs text-slate-400">
                          · {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        {n.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markOneRead(n.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark read
                      </button>
                    )}
                    <Link
                      href={n.link}
                      onClick={() => {
                        if (!n.isRead) markOneRead(n.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Open
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
