"use client";

import React from "react";
import { Loader2, X, AlertTriangle } from "lucide-react";
import type {
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  TeamRole,
  UserRole,
} from "@/lib/types";

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export function Avatar({
  name,
  color = "#4F46E5",
  size = "md",
}: {
  name: string;
  color?: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const sizes = {
    xs: "w-6 h-6 text-[10px]",
    sm: "w-7 h-7 text-xs",
    md: "w-9 h-9 text-xs",
    lg: "w-12 h-12 text-base",
  };
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none ${sizes[size]}`}
      style={{ backgroundColor: color }}
      title={name}
    >
      {initials(name) || "?"}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole | TeamRole }) {
  const styles: Record<string, string> = {
    admin: "bg-indigo-50 text-indigo-700 border-indigo-200",
    owner: "bg-violet-50 text-violet-700 border-violet-200",
    manager: "bg-sky-50 text-sky-700 border-sky-200",
    member: "bg-slate-100 text-slate-700 border-slate-200",
  };
  const label = role.charAt(0).toUpperCase() + role.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
        styles[role] || styles.member
      }`}
    >
      {label}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<TaskStatus, { label: string; cls: string; dot: string }> = {
    pending: {
      label: "Pending",
      cls: "bg-amber-50 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    in_progress: {
      label: "In Progress",
      cls: "bg-sky-50 text-sky-800 border-sky-200",
      dot: "bg-sky-500",
    },
    completed: {
      label: "Completed",
      cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
      dot: "bg-emerald-500",
    },
  };
  const item = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} />
      {item.label}
    </span>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const map: Record<TaskPriority, { label: string; cls: string }> = {
    low: {
      label: "Low",
      cls: "bg-slate-100 text-slate-700 border-slate-200",
    },
    medium: {
      label: "Medium",
      cls: "bg-amber-50 text-amber-700 border-amber-200",
    },
    high: {
      label: "High",
      cls: "bg-rose-50 text-rose-700 border-rose-200",
    },
  };
  const item = map[priority];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${item.cls}`}
    >
      {item.label}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const map: Record<ProjectStatus, { label: string; cls: string }> = {
    planning: {
      label: "Planning",
      cls: "bg-violet-50 text-violet-700 border-violet-200",
    },
    active: {
      label: "Active",
      cls: "bg-sky-50 text-sky-700 border-sky-200",
    },
    on_hold: {
      label: "On Hold",
      cls: "bg-amber-50 text-amber-700 border-amber-200",
    },
    completed: {
      label: "Completed",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
  };
  const item = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.cls}`}
    >
      {item.label}
    </span>
  );
}

export function ProgressBar({
  value,
  colorClass = "bg-indigo-600",
}: {
  value: number;
  colorClass?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-300 ${
          pct === 100 ? "bg-emerald-500" : colorClass
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4">
      <div
        className={`w-full ${maxWidth} rounded-2xl border border-slate-200 bg-white shadow-2xl max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {description && (
              <p className="mt-0.5 text-xs text-slate-500">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <div
          className={`rounded-full p-2 shrink-0 ${
            destructive
              ? "bg-rose-50 text-rose-600"
              : "bg-amber-50 text-amber-600"
          }`}
        >
          <AlertTriangle className="w-5 h-5" />
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      </div>
      <div className="mt-6 flex justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
            destructive
              ? "bg-rose-600 hover:bg-rose-700"
              : "bg-indigo-600 hover:bg-indigo-700"
          }`}
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500 gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
      <div className="mb-3 rounded-xl bg-slate-100 p-3 text-slate-500">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function formatShortDate(isoOrYmd: string | null | undefined): string {
  if (!isoOrYmd) return "No due date";
  const str = isoOrYmd.slice(0, 10);
  const [y, m, d] = str.split("-").map(Number);
  if (!y || !m || !d) return str;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}
