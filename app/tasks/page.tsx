"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthContext";
import { TaskBoardAndList } from "@/components/TaskBoardAndList";
import { LoadingState } from "@/components/ui/Primitives";
import type { ProjectView, SafeUser, TaskView } from "@/lib/types";

export default function MyTasksPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [tasksRes, projRes, usersRes] = await Promise.all([
        fetch(`/api/tasks?scope=${scope}`, { cache: "no-store" }),
        fetch("/api/projects", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (tasksRes.ok) {
        const d = await tasksRes.json();
        setTasks(d.tasks || []);
      }
      if (projRes.ok) {
        const d = await projRes.json();
        setProjects(d.projects || []);
      }
      if (usersRes.ok) {
        const d = await usersRes.json();
        setUsers(d.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, scope]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <AppShell
      title="My Tasks"
      subtitle="Search, filter, sort, and track your work across List and Kanban views."
    >
      {loading ? (
        <LoadingState label="Loading tasks..." />
      ) : (
        <TaskBoardAndList
          tasks={tasks}
          projects={projects}
          users={users}
          defaultView={user?.preferences.defaultTaskView || "kanban"}
          showScopeToggle
          scope={scope}
          onScopeChange={setScope}
          onTasksChanged={loadData}
        />
      )}
    </AppShell>
  );
}
