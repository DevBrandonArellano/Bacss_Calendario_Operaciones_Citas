import { CheckCircle2 } from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ResourceView } from "@/components/ui/ResourceView";
import { useAuth } from "@/features/auth/useAuth";
import { createTask, listTasks, updateTaskStatus } from "@/features/tasks/api";
import { isOpen, isOverdue } from "@/features/tasks/taskRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { cn } from "@/lib/cn";
import { formatDateEs, parseISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { OWNER_WRITE_PERMISSION } from "@/lib/ownerPermissions";
import { TASK_STATUS_LABELS, type Task, type TaskOwnerType } from "@/types/task";

interface TasksPanelProps {
  ownerType: TaskOwnerType;
  ownerId: string;
}

/** Tareas de seguimiento de un registro: listado, alta y completar si hay permiso. */
export function TasksPanel({ ownerType, ownerId }: TasksPanelProps) {
  const { can } = useAuth();
  const canWrite = can(OWNER_WRITE_PERMISSION[ownerType]);
  const loader = useCallback(() => listTasks(ownerType, ownerId), [ownerType, ownerId]);
  const [state, reload] = useAsyncResource(loader);

  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const titleError = submitted && !title.trim() ? "Escribe qué hay que hacer." : null;

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!title.trim() || creating) return;
    setCreating(true);
    setActionError(null);
    try {
      await createTask({ owner_type: ownerType, owner_id: ownerId, title: title.trim(), due_date: dueDate || null });
      setTitle("");
      setDueDate("");
      setSubmitted(false);
      reload();
    } catch (error) {
      setActionError(errorMessage(error, "No se pudo agregar la tarea."));
    } finally {
      setCreating(false);
    }
  }

  async function handleComplete(task: Task) {
    setBusyId(task.id);
    setActionError(null);
    try {
      await updateTaskStatus(task.id, "completed");
      reload();
    } catch (error) {
      setActionError(errorMessage(error, "No se pudo actualizar la tarea."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ResourceView state={state} errorTitle="No se pudo cargar la lista de tareas" onRetry={reload} skeletonClassName="h-20">
        {(data) =>
          data.results.length === 0 ? (
            <p className="m-0 text-sm text-muted">Sin tareas todavía.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
              {data.results.map((task) => {
                const overdue = isOverdue(task);
                return (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className={cn("block text-sm font-medium", isOpen(task) ? "text-ink" : "text-muted line-through")}>{task.title}</span>
                      <span className="block text-xs text-muted">
                        {TASK_STATUS_LABELS[task.status]}
                        {task.due_date && (
                          <>
                            {" · "}
                            <span className={overdue ? "font-semibold text-negative" : undefined}>
                              {overdue ? "Venció el " : "Vence el "}
                              {formatDateEs(parseISODate(task.due_date))}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    {canWrite && isOpen(task) && (
                      <Button size="sm" variant="ghost" disabled={busyId === task.id} onClick={() => void handleComplete(task)} aria-label={`Marcar completada: ${task.title}`}>
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        Completar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        }
      </ResourceView>

      {actionError && (
        <p role="alert" className="form-error m-0">
          {actionError}
        </p>
      )}

      {canWrite && (
        <form onSubmit={handleCreate} noValidate aria-label="Nueva tarea" className="flex flex-col gap-3 border-t border-line pt-4">
          <Field label="Título" error={titleError}>
            {(control) => <input {...control} required value={title} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
          <Field label="Fecha límite (opcional)">
            {(control) => <input {...control} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}
          </Field>
          <div>
            <Button type="submit" disabled={creating}>
              {creating ? "Agregando..." : "Agregar tarea"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
