"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  BarChart3,
  Download,
  FileText,
  FolderKanban,
  CheckSquare,
  AlertTriangle,
  CheckCircle2,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { useToast } from "@/components/ToastContext";
import { toCsvString } from "@/lib/csv";
import {
  Avatar,
  LoadingState,
  ProgressBar,
  ProjectStatusBadge,
  RoleBadge,
  formatShortDate,
} from "@/components/ui/Primitives";
import type { ProjectView, ReportsData, TeamView } from "@/lib/types";

export default function ReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [reports, setReports] = useState<ReportsData | null>(null);
  const [teams, setTeams] = useState<TeamView[]>([]);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [loading, setLoading] = useState(true);

  const [teamId, setTeamId] = useState("all");
  const [projectId, setProjectId] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      fetch("/api/teams", { cache: "no-store" }),
      fetch("/api/projects", { cache: "no-store" }),
    ]).then(async ([tRes, pRes]) => {
      if (!active) return;
      if (tRes.ok) {
        const td = await tRes.json();
        setTeams(td.teams || []);
      }
      if (pRes.ok) {
        const pd = await pRes.json();
        setProjects(pd.projects || []);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const qs = new URLSearchParams();
    if (teamId !== "all") qs.set("teamId", teamId);
    if (projectId !== "all") qs.set("projectId", projectId);
    if (startDate) qs.set("startDate", startDate);
    if (endDate) qs.set("endDate", endDate);

    fetch(`/api/reports?${qs.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        if (active && res.ok) {
          setReports(await res.json());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, teamId, projectId, startDate, endDate]);

  const exportCsv = () => {
    if (!reports) return;
    const sections: string[] = [];

    sections.push("=== PROJECT REPORTS ===");
    sections.push(
      toCsvString(
        [
          "Project",
          "Team",
          "Manager",
          "Status",
          "Start Date",
          "Expected Completion",
          "Total Tasks",
          "Completed",
          "Overdue",
          "Completion %",
        ],
        reports.projectReport.projects.map((p) => [
          p.name,
          p.teamName,
          p.managerName,
          p.status,
          p.startDate,
          p.expectedCompletionDate,
          p.totalTasks,
          p.completedTasks,
          p.overdueTasks,
          `${p.completionPercentage}%`,
        ])
      )
    );

    sections.push("\n=== TASK SUMMARY ===");
    sections.push(
      toCsvString(
        [
          "Total Tasks",
          "Pending",
          "In Progress",
          "Completed",
          "Overdue",
          "Completion Rate",
        ],
        [
          [
            reports.taskReport.totalTasks,
            reports.taskReport.pendingTasks,
            reports.taskReport.inProgressTasks,
            reports.taskReport.completedTasks,
            reports.taskReport.overdueTasks,
            `${reports.taskReport.completionRate}%`,
          ],
        ]
      )
    );

    sections.push("\n=== TEAM PERFORMANCE ===");
    sections.push(
      toCsvString(
        [
          "Member",
          "Email",
          "Role",
          "Assigned",
          "Completed",
          "In Progress",
          "Pending",
          "Overdue",
          "Productivity %",
        ],
        reports.teamPerformance.map((m) => [
          m.userName,
          m.userEmail,
          m.role,
          m.assignedTasks,
          m.completedTasks,
          m.inProgressTasks,
          m.pendingTasks,
          m.overdueTasks,
          `${m.productivityRate}%`,
        ])
      )
    );

    const blob = new Blob([sections.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `teamflow-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV report exported");
  };

  const exportPdf = () => {
    if (!reports) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text("TeamFlow — Project & Productivity Report", 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(
      `Generated on ${new Date().toLocaleDateString()} · ${reports.projectReport.totalProjects} projects · ${reports.taskReport.totalTasks} tasks`,
      14,
      25
    );

    // Summary Table
    autoTable(doc, {
      startY: 32,
      head: [
        [
          "Total Projects",
          "Active",
          "Completed",
          "Delayed",
          "Avg Progress",
          "Total Tasks",
          "Task Completion",
          "Overdue Tasks",
        ],
      ],
      body: [
        [
          reports.projectReport.totalProjects,
          reports.projectReport.activeProjects,
          reports.projectReport.completedProjects,
          reports.projectReport.delayedProjects,
          `${reports.projectReport.overallProgress}%`,
          reports.taskReport.totalTasks,
          `${reports.taskReport.completionRate}%`,
          reports.taskReport.overdueTasks,
        ],
      ],
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229] },
      styles: { fontSize: 8 },
    });

    const afterSummaryY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 55;

    // Projects Table
    doc.setFontSize(12);
    doc.setTextColor(15);
    doc.text("Project Progress Breakdown", 14, afterSummaryY + 10);
    autoTable(doc, {
      startY: afterSummaryY + 14,
      head: [
        ["Project", "Team", "Manager", "Status", "Due Date", "Tasks", "Progress"],
      ],
      body: reports.projectReport.projects.map((p) => [
        p.name,
        p.teamName,
        p.managerName,
        p.status,
        p.expectedCompletionDate,
        `${p.completedTasks}/${p.totalTasks}`,
        `${p.completionPercentage}%`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 41, 59] },
    });

    const afterProjectsY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 110;

    // Team Performance Table
    doc.setFontSize(12);
    doc.text("Team Member Productivity", 14, afterProjectsY + 10);
    autoTable(doc, {
      startY: afterProjectsY + 14,
      head: [
        [
          "Member",
          "Role",
          "Assigned",
          "Completed",
          "Pending",
          "Overdue",
          "Productivity",
        ],
      ],
      body: reports.teamPerformance.map((m) => [
        m.userName,
        m.role,
        m.assignedTasks,
        m.completedTasks,
        m.pendingTasks,
        m.overdueTasks,
        `${m.productivityRate}%`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [16, 185, 129] },
    });

    doc.save(`teamflow-report-${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast("PDF report exported");
  };

  return (
    <AppShell
      title="Reports & Analytics"
      subtitle="Monitor project health, task completion rates, and individual team member productivity."
      actions={
        reports ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={exportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        ) : undefined
      }
    >
      {/* Filters Bar */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shadow-xs">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Team
          </label>
          <select
            value={teamId}
            onChange={(e) => {
              setTeamId(e.target.value);
              setProjectId("all");
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Project
          </label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          >
            <option value="all">All Projects</option>
            {projects
              .filter((p) => teamId === "all" || p.teamId === teamId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {loading || !reports ? (
        <LoadingState label="Generating analytics report..." />
      ) : (
        <div className="space-y-6">
          {/* Project & Task Summary Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Project Reports */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-indigo-600" />
                  Project Reports
                </h2>
                <span className="text-xs font-bold text-indigo-600">
                  {reports.projectReport.overallProgress}% Overall Progress
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MiniStat
                  label="Total"
                  value={reports.projectReport.totalProjects}
                />
                <MiniStat
                  label="Active"
                  value={reports.projectReport.activeProjects}
                  tone="text-sky-700"
                />
                <MiniStat
                  label="Completed"
                  value={reports.projectReport.completedProjects}
                  tone="text-emerald-700"
                />
                <MiniStat
                  label="Delayed"
                  value={reports.projectReport.delayedProjects}
                  tone="text-rose-600"
                />
              </div>

              <ProgressBar value={reports.projectReport.overallProgress} />
            </div>

            {/* Task Reports */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                  Task Reports
                </h2>
                <span className="text-xs font-bold text-emerald-600">
                  {reports.taskReport.completionRate}% Completion Rate
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <MiniStat label="Total" value={reports.taskReport.totalTasks} />
                <MiniStat
                  label="Pending"
                  value={reports.taskReport.pendingTasks}
                  tone="text-amber-700"
                />
                <MiniStat
                  label="In Progress"
                  value={reports.taskReport.inProgressTasks}
                  tone="text-sky-700"
                />
                <MiniStat
                  label="Completed"
                  value={reports.taskReport.completedTasks}
                  tone="text-emerald-700"
                />
                <MiniStat
                  label="Overdue"
                  value={reports.taskReport.overdueTasks}
                  tone="text-rose-600"
                />
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
                <span>
                  High priority:{" "}
                  <strong className="text-rose-600">
                    {reports.taskReport.byPriority.high}
                  </strong>
                </span>
                <span>
                  Medium:{" "}
                  <strong className="text-amber-600">
                    {reports.taskReport.byPriority.medium}
                  </strong>
                </span>
                <span>
                  Low:{" "}
                  <strong className="text-slate-700">
                    {reports.taskReport.byPriority.low}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Project Completion Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              Project Completion Breakdown
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 pr-4">Project</th>
                    <th className="py-2.5 pr-4">Team</th>
                    <th className="py-2.5 pr-4">Manager</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Expected Date</th>
                    <th className="py-2.5 pr-4">Tasks</th>
                    <th className="py-2.5 w-44">Completion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.projectReport.projects.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        <Link
                          href={`/projects/${p.id}`}
                          className="hover:text-indigo-600"
                        >
                          {p.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{p.teamName}</td>
                      <td className="py-3 pr-4 text-slate-600">
                        {p.managerName}
                      </td>
                      <td className="py-3 pr-4">
                        <ProjectStatusBadge status={p.status} />
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {formatShortDate(p.expectedCompletionDate)}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {p.completedTasks}/{p.totalTasks}
                        {p.overdueTasks > 0 && (
                          <span className="ml-1 text-rose-600 font-semibold">
                            ({p.overdueTasks} late)
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <ProgressBar value={p.completionPercentage} />
                          <span className="font-bold text-slate-800 w-9 text-right">
                            {p.completionPercentage}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Team Performance Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-600" />
              Team Member Performance
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2.5 pr-4">Member</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Assigned</th>
                    <th className="py-2.5 pr-4">Completed</th>
                    <th className="py-2.5 pr-4">In Progress</th>
                    <th className="py-2.5 pr-4">Pending</th>
                    <th className="py-2.5 pr-4">Overdue</th>
                    <th className="py-2.5 w-44">Productivity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.teamPerformance.map((m) => (
                    <tr key={m.userId}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={m.userName}
                            color={m.avatarColor}
                            size="xs"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              {m.userName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {m.userEmail}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <RoleBadge role={m.role} />
                      </td>
                      <td className="py-3 pr-4 font-semibold text-slate-800">
                        {m.assignedTasks}
                      </td>
                      <td className="py-3 pr-4 text-emerald-700 font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {m.completedTasks}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-sky-700">
                        {m.inProgressTasks}
                      </td>
                      <td className="py-3 pr-4 text-amber-700">
                        {m.pendingTasks}
                      </td>
                      <td className="py-3 pr-4">
                        {m.overdueTasks > 0 ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {m.overdueTasks}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <ProgressBar
                            value={m.productivityRate}
                            colorClass="bg-emerald-500"
                          />
                          <span className="font-bold text-slate-800 w-9 text-right">
                            {m.productivityRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function MiniStat({
  label,
  value,
  tone = "text-slate-900",
}: {
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${tone}`}>{value}</div>
    </div>
  );
}
