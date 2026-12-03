"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FolderKanban,
  CheckSquare,
  Clock,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Mail,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import {
  Avatar,
  LoadingState,
  ProgressBar,
  ProjectStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
  formatRelativeTime,
  formatShortDate,
} from "@/components/ui/Primitives";
import type { DashboardData } from "@/lib/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async (res) => {
        if (active && res.ok) {
          setData(await res.json());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <AppShell
      title="Dashboard"
      subtitle={
        user
          ? `Welcome back, ${user.name} · ${user.role.charAt(0).toUpperCase() + user.role.slice(1)} Overview`
          : undefined
      }
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/projects"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            Projects
          </Link>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Manage Tasks
          </Link>
        </div>
      }
    >
      {loading || !data ? (
        <LoadingState label="Loading your workspace overview..." />
      ) : (
        <div className="space-y-6">
          {/* Pending Invitations Banner */}
          {data.pendingInvitations > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-600 p-2 text-white">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-indigo-950">
                    You have {data.pendingInvitations} pending team{" "}
                    {data.pendingInvitations === 1 ? "invitation" : "invitations"}
                  </p>
                  <p className="text-xs text-indigo-700">
                    Review and accept or decline invitations in the Teams hub.
                  </p>
                </div>
              </div>
              <Link
                href="/teams"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Review Invitations
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Primary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <StatCard
              label="Total Projects"
              value={data.stats.totalProjects}
              icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
              bg="bg-indigo-50"
            />
            <StatCard
              label={user?.role === "member" ? "My Tasks" : "Total Tasks"}
              value={data.stats.totalTasks}
              icon={<CheckSquare className="w-4 h-4 text-slate-700" />}
              bg="bg-slate-100"
            />
            <StatCard
              label="Pending"
              value={data.stats.pendingTasks}
              icon={<Clock className="w-4 h-4 text-amber-600" />}
              bg="bg-amber-50"
            />
            <StatCard
              label="In Progress"
              value={data.stats.inProgressTasks}
              icon={<PlayCircle className="w-4 h-4 text-sky-600" />}
              bg="bg-sky-50"
            />
            <StatCard
              label="Completed"
              value={data.stats.completedTasks}
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              bg="bg-emerald-50"
            />
            <StatCard
              label="Overdue"
              value={data.stats.overdueTasks}
              icon={<AlertTriangle className="w-4 h-4 text-rose-600" />}
              bg="bg-rose-50"
              highlight={data.stats.overdueTasks > 0}
            />
          </div>

          {/* Overall Project Completion Progress */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Overall Project Completion Progress
                </h2>
                <p className="text-xs text-slate-500">
                  Average completion across {data.stats.totalProjects} accessible{" "}
                  {data.stats.totalProjects === 1 ? "project" : "projects"}
                </p>
              </div>
              <span className="text-2xl font-bold text-indigo-600">
                {data.stats.overallCompletion}%
              </span>
            </div>
            <ProgressBar value={data.stats.overallCompletion} />
          </div>

          {/* Recent Projects & Recently Updated Tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recently Created Projects */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recently Created Projects
                </h2>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  View all <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {data.recentProjects.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No projects yet. Create a team and start your first project.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.recentProjects.map((p) => (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="block rounded-xl border border-slate-100 p-3.5 hover:border-indigo-200 hover:bg-slate-50/70 transition"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {p.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {p.teamName} · PM: {p.managerName}
                          </div>
                        </div>
                        <ProjectStatusBadge status={p.status} />
                      </div>
                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">
                            {p.completedTasks}/{p.totalTasks} tasks completed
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

            {/* Recently Updated Tasks */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Recently Updated Tasks
                </h2>
                <Link
                  href="/tasks"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  View all <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {data.recentTasks.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No tasks assigned or available yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentTasks.map((t) => (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:bg-slate-50/70 rounded-lg px-2 -mx-2 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {t.title}
                          </span>
                          {t.isOverdue && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{t.projectName}</span>
                          <span>·</span>
                          <span>Due {formatShortDate(t.dueDate)}</span>
                          <span>·</span>
                          <span>Updated {formatRelativeTime(t.updatedAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {t.assigneeName && (
                          <Avatar
                            name={t.assigneeName}
                            color={t.assigneeAvatarColor || "#4F46E5"}
                            size="xs"
                          />
                        )}
                        <TaskPriorityBadge priority={t.priority} />
                        <TaskStatusBadge status={t.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function StatCard({
  label,
  value,
  icon,
  bg,
  highlight = false,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  bg: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-xs ${
        highlight ? "border-rose-200 ring-1 ring-rose-100" : "border-slate-200"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`rounded-lg p-1.5 ${bg}`}>{icon}</span>
      </div>
      <div
        className={`mt-2 text-2xl font-bold ${
          highlight ? "text-rose-600" : "text-slate-900"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
