import { describe, expect, it } from "vitest";

import { isOpen, isOverdue } from "@/features/tasks/taskRules";
import type { Task } from "@/types/task";

const base = { id: "t", title: "x", status: "pending", due_date: "2026-12-16" } as Task;

describe("taskRules", () => {
  it.each([
    ["abierta con fecha pasada", base, true],
    ["vence hoy (no vencida)", { ...base, due_date: "2026-12-17" }, false],
    ["sin fecha", { ...base, due_date: null }, false],
    ["completada con fecha pasada", { ...base, status: "completed" }, false],
    ["cancelada", { ...base, status: "cancelled" }, false],
  ] as [string, Task, boolean][])("%s", (_name, task, expected) => {
    expect(isOverdue(task, "2026-12-17")).toBe(expected);
  });

  it("en curso sigue abierta", () => {
    expect(isOpen({ ...base, status: "in_progress" })).toBe(true);
  });
});
