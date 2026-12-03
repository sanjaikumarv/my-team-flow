"use client";

import React, { useState } from "react";
import {
  CheckSquare,
  Layers,
  Loader2,
  ShieldCheck,
  Users,
  BarChart3,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const DEMO_ACCOUNTS = [
  {
    label: "Admin",
    name: "Elena Vance",
    email: "admin@teamflow.app",
    badge: "Full control",
  },
  {
    label: "Manager",
    name: "Marcus Chen",
    email: "manager@teamflow.app",
    badge: "Teams & Projects",
  },
  {
    label: "Member",
    name: "Alex Rivera",
    email: "member@teamflow.app",
    badge: "Tasks & Collaboration",
  },
];

export function AuthForms() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { name, email, password, jobTitle };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      showToast(
        mode === "login"
          ? `Welcome back, ${data.user.name}!`
          : `Welcome to TeamFlow, ${data.user.name}!`
      );
      await refreshUser();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemoLogin = async (demoEmail: string) => {
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: "Password123!" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Demo login failed.");
        return;
      }
      showToast(`Signed in as ${data.user.name} (${data.user.role})`);
      await refreshUser();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/25 via-transparent to-sky-500/15 pointer-events-none" />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Layers className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight">TeamFlow</span>
          </div>
          <h1 className="mt-10 text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Organize teams, ship projects, and track every task in one place.
          </h1>
          <p className="mt-4 text-slate-300 text-sm lg:text-base leading-relaxed max-w-md">
            Built for collaborative teams with role-based workspaces, Kanban &
            list boards, task activity histories, CSV bulk imports, and instant
            productivity reports.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <Users className="w-5 h-5 text-indigo-400 mb-2" />
              <div className="text-sm font-semibold">Teams & Invitations</div>
              <p className="text-xs text-slate-400 mt-1">
                Invite registered users, assign roles, and manage ownership.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <CheckSquare className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-semibold">Kanban & List Views</div>
              <p className="text-xs text-slate-400 mt-1">
                Track tasks across Pending, In Progress, and Completed stages.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <ShieldCheck className="w-5 h-5 text-sky-400 mb-2" />
              <div className="text-sm font-semibold">Role-Based Access</div>
              <p className="text-xs text-slate-400 mt-1">
                Tailored permissions for Admins, Managers, and Members.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <BarChart3 className="w-5 h-5 text-amber-400 mb-2" />
              <div className="text-sm font-semibold">Reports & CSV/PDF</div>
              <p className="text-xs text-slate-400 mt-1">
                Monitor overdue tasks, member velocity, and export reports.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 mt-10 text-xs text-slate-400">
          TeamFlow Collaborative Workspace
        </p>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Create Account
              </button>
            </div>

            <h2 className="text-xl font-bold text-slate-900">
              {mode === "login"
                ? "Sign in to TeamFlow"
                : "Create your TeamFlow account"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {mode === "login"
                ? "Enter your workspace credentials or pick a demo role below."
                : "Register to create teams, accept invitations, and manage tasks."}
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Job Title (optional)
                    </label>
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="Product Engineer"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === "login" ? "Sign In" : "Register Account"}
              </button>
            </form>
          </div>

          {/* Demo Accounts Quick Switcher */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Quick Demo Sign-In
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                Password123!
              </span>
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => quickDemoLogin(acc.email)}
                  className="w-full flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition disabled:opacity-50"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {acc.name}
                      </span>
                      <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {acc.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {acc.email} · {acc.badge}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
