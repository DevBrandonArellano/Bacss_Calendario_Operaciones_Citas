import { AlertTriangle, Clock, Coffee, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { ResourceView } from "@/components/ui/ResourceView";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { pluralize } from "@/lib/format";
import { createSchedule, deleteSchedule, listAllSchedules, updateSchedule } from "@/features/scheduling/api";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { ScheduleSlotDialog, type SlotFormValues } from "@/features/scheduling/ScheduleSlotDialog";
import {
  employeesWithoutSchedule,
  ownerFromKey,
  ownerKey,
  schedulesByWeekday,
  schedulesOf,
  shortTime,
  toApiTime,
  WEEKDAYS,
  type ScheduleOwner,
} from "@/features/scheduling/schedulingRules";
import type { Branch } from "@/types/branch";
import type { Schedule } from "@/types/schedule";
import type { Employee } from "@/types/service";

interface WeeklySchedulePanelProps {
  branches: Branch[];
  employees: Employee[];
  canWrite: boolean;
  /** Dueño preseleccionado (p. ej. desde «Horario» en Profesionales): `employee:<id>` o `branch:<id>`. */
  initialOwnerKey?: string | null;
}

type EditorState = { mode: "create"; initial: SlotFormValues } | { mode: "edit"; schedule: Schedule; initial: SlotFormValues };

const NEW_SLOT: SlotFormValues = { weekday: 0, start: "09:00", end: "17:00", isBreak: false };

export function WeeklySchedulePanel({ branches, employees, canWrite, initialOwnerKey }: WeeklySchedulePanelProps) {
  const loader = useCallback(() => listAllSchedules(), []);
  const [state, reload] = useAsyncResource(loader);

  const defaultOwner: ScheduleOwner | null = branches[0]
    ? { kind: "branch", id: branches[0].id }
    : employees[0]
      ? { kind: "employee", id: employees[0].id }
      : null;
  const [selectedKey, setSelectedKey] = useState(() => {
    const requested = initialOwnerKey ? ownerFromKey(initialOwnerKey) : null;
    // Solo se acepta un dueño que exista en las listas (un enlace viejo no deja el selector vacío).
    const pool = requested?.kind === "branch" ? branches : employees;
    if (requested && pool.some((item) => item.id === requested.id)) return ownerKey(requested);
    return defaultOwner ? ownerKey(defaultOwner) : "";
  });
  const owner = ownerFromKey(selectedKey);
  const ownerName = useMemo(() => {
    if (!owner) return "";
    if (owner.kind === "branch") {
      // Muchas sucursales ya se llaman «Sucursal X»: no se antepone la palabra dos veces.
      const name = branches.find((b) => b.id === owner.id)?.name ?? "";
      return /^sucursal\b/i.test(name) ? name : `la sucursal ${name}`;
    }
    return employees.find((e) => e.id === owner.id)?.full_name ?? "";
  }, [owner, branches, employees]);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [toDelete, setToDelete] = useState<Schedule | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  function closeDialogs() {
    setEditor(null);
    setToDelete(null);
    setActionError(null);
  }

  async function run(action: () => Promise<unknown>, fallback: string) {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      closeDialogs();
      reload();
    } catch (error) {
      setActionError(errorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }

  function saveSlot(values: SlotFormValues) {
    if (!owner || !editor) return;
    const payload = {
      weekday: values.weekday,
      start_time: toApiTime(values.start),
      end_time: toApiTime(values.end),
      is_break: values.isBreak,
    };
    if (editor.mode === "edit") {
      void run(() => updateSchedule(editor.schedule.id, payload), "No se pudo guardar el tramo.");
      return;
    }
    void run(
      () =>
        createSchedule({
          ...payload,
          branch: owner.kind === "branch" ? owner.id : null,
          employee: owner.kind === "employee" ? owner.id : null,
        }),
      "No se pudo guardar el tramo."
    );
  }

  if (!owner) {
    return (
      <EmptyState
        icon={Clock}
        title="Aún no hay sucursales ni profesionales"
        description="Registra una sucursal o un profesional para poder definir su horario."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-4">
        <div className="max-w-md">
          <Field label="Horario de" hint="La agenda solo ofrece horarios dentro del horario de la sucursal y del profesional a la vez.">
            {(control) => (
              <select {...control} value={selectedKey} onChange={(event) => setSelectedKey(event.target.value)}>
                {branches.length > 0 && (
                  <optgroup label="Sucursales">
                    {branches.map((branch) => (
                      <option key={branch.id} value={ownerKey({ kind: "branch", id: branch.id })}>
                        {branch.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {employees.length > 0 && (
                  <optgroup label="Profesionales">
                    {employees.map((employee) => (
                      <option key={employee.id} value={ownerKey({ kind: "employee", id: employee.id })}>
                        {employee.full_name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            )}
          </Field>
        </div>
      </Card>

      <ResourceView state={state} errorTitle="No se pudieron cargar los horarios" onRetry={reload} skeletonClassName="h-96">
        {({ results }) => {
          const missing = employeesWithoutSchedule(results, employees);
          const days = schedulesByWeekday(schedulesOf(results, owner));
          return (
            <>
              {missing.length > 0 && <MissingScheduleNotice employees={missing} onPick={(id) => setSelectedKey(ownerKey({ kind: "employee", id }))} />}
              <section aria-label={`Horario semanal de ${ownerName}`} className="flex flex-col gap-3">
                {canWrite && (
                  <div className="flex justify-end">
                    <Button variant="primary" size="sm" onClick={() => setEditor({ mode: "create", initial: NEW_SLOT })}>
                      <Plus className="size-4" aria-hidden="true" />
                      Añadir tramo
                    </Button>
                  </div>
                )}
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {days.map((day) => (
                    <li key={day.weekday} className="grid gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-[8rem_1fr]">
                      <p className="m-0 font-semibold text-ink">{day.label}</p>
                      {day.working.length === 0 && day.breaks.length === 0 ? (
                        <p className="m-0 text-sm text-muted">Cerrado · sin horario</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {[...day.working, ...day.breaks].map((slot) => (
                            <SlotChip
                              key={slot.id}
                              slot={slot}
                              canWrite={canWrite}
                              onEdit={() =>
                                setEditor({
                                  mode: "edit",
                                  schedule: slot,
                                  initial: { weekday: slot.weekday, start: slot.start_time, end: slot.end_time, isBreak: slot.is_break },
                                })
                              }
                              onDelete={() => setToDelete(slot)}
                            />
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          );
        }}
      </ResourceView>

      {editor && (
        <ScheduleSlotDialog
          mode={editor.mode}
          ownerName={ownerName}
          initial={editor.initial}
          busy={busy}
          error={actionError}
          onSubmit={saveSlot}
          onClose={closeDialogs}
        />
      )}
      {toDelete && (
        <ConfirmActionDialog
          title="Eliminar tramo"
          message={`Se eliminará el ${toDelete.is_break ? "descanso" : "horario"} del ${WEEKDAYS[toDelete.weekday].toLowerCase()} de ${shortTime(toDelete.start_time)} a ${shortTime(toDelete.end_time)}. Las citas ya agendadas no se modifican.`}
          busy={busy}
          error={actionError}
          onConfirm={() => void run(() => deleteSchedule(toDelete.id), "No se pudo eliminar el tramo.")}
          onClose={closeDialogs}
        />
      )}
    </div>
  );
}

interface SlotChipProps {
  slot: Schedule;
  canWrite: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function SlotChip({ slot, canWrite, onEdit, onDelete }: SlotChipProps) {
  const range = `${shortTime(slot.start_time)} – ${shortTime(slot.end_time)}`;
  const label = slot.is_break ? `Descanso ${range}` : range;
  const Icon = slot.is_break ? Coffee : Clock;
  return (
    <span
      className={
        slot.is_break
          ? "inline-flex items-center gap-1.5 rounded-full border border-dashed border-line bg-subtle py-1 pl-3 pr-1 text-sm text-muted"
          : "inline-flex items-center gap-1.5 rounded-full border border-brand bg-brand-soft py-1 pl-3 pr-1 text-sm font-medium text-ink"
      }
    >
      <Icon className="size-4" aria-hidden="true" />
      {label}
      {canWrite && (
        <>
          <Button variant="ghost" size="sm" className="min-h-7 px-1.5" aria-label={`Editar ${label}`} onClick={onEdit}>
            <Pencil className="size-3.5" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="sm" className="min-h-7 px-1.5" aria-label={`Eliminar ${label}`} onClick={onDelete}>
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </>
      )}
    </span>
  );
}

function MissingScheduleNotice({ employees, onPick }: { employees: Employee[]; onPick: (id: string) => void }) {
  return (
    <div role="status" className="flex gap-3 rounded-card border border-line bg-caution-soft p-4 text-sm text-ink">
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-caution" aria-hidden="true" />
      <div>
        <p className="m-0 font-semibold">
          {pluralize(employees.length, "profesional no recibirá", "profesionales no recibirán")} citas
        </p>
        <p className="m-0 mt-1 text-muted">Sin horario propio, la agenda no les ofrece ningún hueco para reservar. Define su horario:</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {employees.map((employee) => (
            <Button key={employee.id} size="sm" onClick={() => onPick(employee.id)}>
              {employee.full_name}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
