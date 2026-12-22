import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { BLOCK_REASON_LABELS, FULL_DAY, ownerFromKey } from "@/features/scheduling/schedulingRules";
import type { Branch } from "@/types/branch";
import type { AvailabilityBlockInput, BlockReason } from "@/types/schedule";
import type { Employee } from "@/types/service";

const COMPANY_SCOPE = "company";

interface BlockDialogProps {
  branches: Branch[];
  employees: Employee[];
  defaultDate: string;
  busy: boolean;
  error: string | null;
  onSubmit: (payload: AvailabilityBlockInput) => void;
  onClose: () => void;
}

/** Nuevo bloqueo puntual: vacaciones, feriado, ausencia o bloqueo manual de una fecha. */
export function BlockDialog({ branches, employees, defaultDate, busy, error, onSubmit, onClose }: BlockDialogProps) {
  const [scope, setScope] = useState(COMPANY_SCOPE);
  const [date, setDate] = useState(defaultDate);
  const [fullDay, setFullDay] = useState(true);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("13:00");
  const [reason, setReason] = useState<BlockReason>("vacation");
  const [notes, setNotes] = useState("");

  const rangeError = !fullDay && start >= end ? "La hora de fin debe ser posterior a la de inicio." : null;
  const dateError = date && date < defaultDate ? "No se pueden crear bloqueos en fechas pasadas." : null;
  const invalid = !date || Boolean(rangeError) || Boolean(dateError);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (invalid || busy) return;
    const owner = ownerFromKey(scope);
    onSubmit({
      branch: owner?.kind === "branch" ? owner.id : null,
      employee: owner?.kind === "employee" ? owner.id : null,
      date,
      start_time: fullDay ? FULL_DAY.start : start,
      end_time: fullDay ? FULL_DAY.end : end,
      reason,
      notes: notes.trim(),
    });
  }

  return (
    <Dialog
      title="Nuevo bloqueo"
      description="Durante el bloqueo no se ofrecerán horarios para reservar. Las citas ya agendadas no se cancelan."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="block-form" disabled={busy || invalid}>
            {busy ? "Guardando..." : "Guardar bloqueo"}
          </Button>
        </>
      }
    >
      <form id="block-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Field label="Aplica a">
          {(control) => (
            <select {...control} value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value={COMPANY_SCOPE}>Toda la empresa</option>
              {branches.length > 0 && (
                <optgroup label="Sucursales">
                  {branches.map((branch) => (
                    <option key={branch.id} value={`branch:${branch.id}`}>
                      {branch.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {employees.length > 0 && (
                <optgroup label="Profesionales">
                  {employees.map((employee) => (
                    <option key={employee.id} value={`employee:${employee.id}`}>
                      {employee.full_name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fecha" error={dateError}>
            {(control) => <input {...control} type="date" required min={defaultDate} value={date} onChange={(event) => setDate(event.target.value)} />}
          </Field>
          <Field label="Motivo">
            {(control) => (
              <select {...control} value={reason} onChange={(event) => setReason(event.target.value as BlockReason)}>
                {Object.entries(BLOCK_REASON_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 min-h-0" checked={fullDay} onChange={(event) => setFullDay(event.target.checked)} />
          Todo el día
        </label>
        {!fullDay && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Desde">
              {(control) => <input {...control} type="time" value={start} onChange={(event) => setStart(event.target.value)} />}
            </Field>
            <Field label="Hasta" error={rangeError}>
              {(control) => <input {...control} type="time" value={end} onChange={(event) => setEnd(event.target.value)} />}
            </Field>
          </div>
        )}
        <Field label="Notas (opcional)">
          {(control) => <textarea {...control} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
