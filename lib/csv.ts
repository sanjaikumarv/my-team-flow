import type { TaskPriority, TaskStatus } from "./types";

/**
 * Parses CSV text into rows of string cells (RFC-4180 style quotes supported).
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const clean = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell.trim());
        cell = "";
      } else if (ch === "\n") {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }
  return rows;
}

export function normalizePriority(raw: string): TaskPriority | null {
  const val = raw.trim().toLowerCase();
  if (!val) return "medium";
  if (val === "low" || val === "medium" || val === "high") return val;
  return null;
}

export function normalizeStatus(raw: string): TaskStatus | null {
  const val = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!val) return "pending";
  if (val === "pending" || val === "in_progress" || val === "completed") {
    return val;
  }
  return null;
}

export function isValidYmdDate(raw: string): boolean {
  if (!raw.trim()) return true; // optional due date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return false;
  const d = new Date(`${raw.trim()}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw.trim();
}

export function toCsvString(headers: string[], rows: (string | number)[][]): string {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");
}
