"use client";

import React, { useState } from "react";
import {
  Upload,
  CheckCircle2,
  XCircle,
  Download,
  Loader2,
  FileSpreadsheet,
} from "lucide-react";
import type {
  CsvImportResult,
  CsvPreviewRow,
  ProjectView,
} from "@/lib/types";
import { Modal } from "./ui/Primitives";
import { useToast } from "./ToastContext";

const SAMPLE_CSV = `title,description,assignee_email,priority,status,due_date
Set up automated nightly backups,Configure PostgreSQL snapshot schedule,member@teamflow.app,high,pending,2026-12-20
Write API integration tests,Cover teams and project permission flows,jordan@teamflow.app,medium,in_progress,2026-12-24
Update onboarding documentation,Add screenshots for Kanban board,sofia@teamflow.app,low,pending,2026-12-28
Invalid task missing user,Should flag unknown email,unknown@example.com,high,pending,2026-12-30`;

export function BulkCsvImportModal({
  open,
  onClose,
  projects,
  initialProjectId,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  projects: ProjectView[];
  initialProjectId?: string;
  onImported: () => Promise<void> | void;
}) {
  const { showToast } = useToast();
  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.id || ""
  );
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [previewRows, setPreviewRows] = useState<CsvPreviewRow[] | null>(null);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setCsvText("");
    setFileName("");
    setPreviewRows(null);
    setResult(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);
    setPreviewRows(null);
    setResult(null);
  };

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "teamflow-tasks-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const runPreview = async () => {
    if (!selectedProjectId || !csvText.trim()) {
      showToast("Select a project and upload or paste CSV data.", "error");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to validate CSV.", "error");
        return;
      }
      setPreviewRows(data.rows);
      setResult(null);
    } catch {
      showToast("Network error validating CSV.", "error");
    } finally {
      setLoading(false);
    }
  };

  const confirmImport = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${selectedProjectId}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "confirm", csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Import failed.", "error");
        return;
      }
      setResult(data);
      showToast(`Imported ${data.importedCount} tasks into project`);
      await onImported();
    } catch {
      showToast("Network error importing tasks.", "error");
    } finally {
      setLoading(false);
    }
  };

  const validCount = previewRows?.filter((r) => r.valid).length ?? 0;
  const invalidCount = previewRows?.filter((r) => !r.valid).length ?? 0;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Bulk Import Tasks from CSV"
      description="Upload a CSV file, validate rows, and import valid tasks into your project."
      maxWidth="max-w-3xl"
    >
      {result ? (
        /* Step 7 & 8: Results summary */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <div className="text-lg font-bold text-emerald-900">
                  {result.importedCount} Imported
                </div>
                <div className="text-xs text-emerald-700">
                  Successfully added to project
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3">
              <XCircle className="w-6 h-6 text-rose-600 shrink-0" />
              <div>
                <div className="text-lg font-bold text-rose-900">
                  {result.failedCount} Failed
                </div>
                <div className="text-xs text-rose-700">
                  Skipped due to validation errors
                </div>
              </div>
            </div>
          </div>

          {result.importedTasks.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Successfully Imported Tasks
              </h4>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {result.importedTasks.map((t) => (
                  <div
                    key={t.id}
                    className="px-3.5 py-2 text-xs flex items-center justify-between"
                  >
                    <span className="font-medium text-slate-900">
                      {t.title}
                    </span>
                    <span className="text-slate-500">
                      {t.assigneeName || "Unassigned"} · {t.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.failedRows.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-rose-600 mb-2">
                Failed Records
              </h4>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-rose-200 bg-rose-50/40 divide-y divide-rose-100">
                {result.failedRows.map((f) => (
                  <div key={f.rowNumber} className="px-3.5 py-2 text-xs">
                    <span className="font-semibold text-rose-900">
                      Row {f.rowNumber} ({f.title}):
                    </span>{" "}
                    <span className="text-rose-700">{f.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={reset}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Import Another File
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Step 1: Select project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                1. Target Project
              </label>
              <select
                value={selectedProjectId}
                disabled={Boolean(initialProjectId)}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white disabled:bg-slate-50"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2 justify-start sm:justify-end">
              <button
                type="button"
                onClick={downloadSample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Sample CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV);
                  setFileName("sample-preview.csv");
                  setPreviewRows(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                Load Sample Data
              </button>
            </div>
          </div>

          {/* Step 2: Upload CSV */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              2. Upload CSV File or Paste Content
            </label>
            <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-5 cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/30 transition">
              <Upload className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-medium text-slate-700">
                {fileName
                  ? `Selected: ${fileName}`
                  : "Click to choose a .csv file (columns: title, description, assignee_email, priority, status, due_date)"}
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreviewRows(null);
              }}
              placeholder="title,description,assignee_email,priority,status,due_date"
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={loading || !csvText.trim()}
              onClick={runPreview}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )}
              Validate & Preview CSV
            </button>
          </div>

          {/* Steps 3-5: Validation Review Table */}
          {previewRows && (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Validation Summary: {previewRows.length} rows found
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-emerald-700 font-semibold">
                    ✓ {validCount} valid
                  </span>
                  <span className="text-rose-700 font-semibold">
                    ✕ {invalidCount} invalid
                  </span>
                </div>
              </div>

              <div className="max-h-60 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Assignee</th>
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Due Date</th>
                      <th className="px-3 py-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((r) => (
                      <tr
                        key={r.rowNumber}
                        className={r.valid ? "bg-white" : "bg-rose-50/60"}
                      >
                        <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {r.title || "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {r.resolvedAssigneeName || r.assigneeEmail || "Unassigned"}
                        </td>
                        <td className="px-3 py-2 capitalize">{r.priority}</td>
                        <td className="px-3 py-2">{r.dueDate || "—"}</td>
                        <td className="px-3 py-2">
                          {r.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                            </span>
                          ) : (
                            <span className="text-rose-700 font-medium">
                              {r.errors.join(" ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loading || validCount === 0}
                  onClick={confirmImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Import ({validCount} valid{" "}
                  {validCount === 1 ? "task" : "tasks"})
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
