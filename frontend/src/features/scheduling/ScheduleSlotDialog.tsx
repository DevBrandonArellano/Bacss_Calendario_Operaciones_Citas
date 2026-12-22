import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { shortTime, WEEKDAYS } from "@/features/scheduling/schedulingRules";

export interface SlotFormValues {
  weekday: number;
  start: string;
  end: string;
  isBreak: boolean;
}

interface ScheduleSlotDialogProps {
  mode: "create" | "edit";
  ownerName: string;
  initial: SlotFormValues;
  busy: boolean;
  error: string | null;
  onSubmit: (values: SlotFormValues) => void;
  onClose: () => void;
}

/** Alta o edición de un tramo semanal (horario laboral o descanso) de una sucursal o profesional. */
export function ScheduleSlotDialog({ mode, ownerName, initial, busy, error, onSubmit, onClose }: ScheduleSlotDialogProps) {
  const [values, setValues] = useState<SlotFormValues>({ ...initial, start: shortTime(initial.start), end: shortTime(initial.end) });
  const rangeError = values.start && values.end && values.start >= values.end ? "La hora de fin debe ser posterior a la de inicio." : null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (rangeError || busy) return;
    onSubmit(values);
  }

  return (
    <Dialog
      title={mode === "create" ? "Añadir tramo" : "Editar tramo"}
      description={`Horario semanal de ${ownerName}.`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="schedule-slot-form" disabled={busy || Boolean(rangeError)}>
            {busy ? "Guardando..." : "Guardar"}
          </Button>
        </>
      }
    >
      <form id="schedule-slot-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Field label="Día">
          {(control) => (
            <select {...control} value={values.weekday} onChange={(event) => setValues({ ...values, weekday: Number(event.target.value) })}>
              {WEEKDAYS.map((label, weekday) => (
                <option key={label} value={weekday}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Desde">
            {(control) => (
              <input {...control} type="time" required value={values.start} onChange={(event) => setValues({ ...values, start: event.target.value })} />
            )}
          </Field>
          <Field label="Hasta" error={rangeError}>
            {(control) => (
              <input {...control} type="time" required value={values.end} onChange={(event) => setValues({ ...values, end: event.target.value })} />
            )}
          </Field>
        </div>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 p-0 text-sm font-medium">Tipo de tramo</legend>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="radio" name="slot-kind" className="size-4 min-h-0" checked={!values.isBreak} onChange={() => setValues({ ...values, isBreak: false })} />
              Horario laboral
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="radio" name="slot-kind" className="size-4 min-h-0" checked={values.isBreak} onChange={() => setValues({ ...values, isBreak: true })} />
              Descanso (no se reservan citas)
            </label>
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
