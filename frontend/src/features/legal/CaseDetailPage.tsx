import { CalendarClock, CheckCircle2, ListTodo, MessageSquareText } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/useAuth";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import {
  addCaseEvent,
  createCaseTask,
  createHearing,
  getLegalCase,
  listCaseEvents,
  listCaseTasks,
  listHearings,
  transitionLegalCase,
  updateCaseTask,
  updateHearing,
} from "@/features/legal/api";
import {
  CASE_STATUS_TONE,
  HEARING_STATUS_TONE,
  PRIORITY_TONE,
  caseEventDescription,
  caseEventLabel,
  caseTransitionNeedsConfirmation,
  isCaseTaskOpen,
  isCaseTaskOverdue,
  localDateTimeToIso,
} from "@/features/legal/legalRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import {
  CASE_PRIORITY_LABELS,
  CASE_TASK_STATUS_LABELS,
  HEARING_STATUS_LABELS,
  LEGAL_CASE_STATUS_LABELS,
  VALID_CASE_TRANSITIONS,
  type CaseEvent,
  type CaseTask,
  type Hearing,
  type HearingStatus,
  type LegalCase,
  type LegalCaseStatus,
} from "@/types/legal";

const EVENT_TYPE_SUGGESTIONS = ["Nota", "Llamada", "Reunión", "Presentación de escrito", "Notificación recibida", "Resolución"];

interface CaseView {
  legalCase: LegalCase;
  events: CaseEvent[];
  hearings: Hearing[];
  tasks: CaseTask[];
}

async function loadCase(id: string): Promise<CaseView> {
  const [legalCase, events, hearings, tasks] = await Promise.all([getLegalCase(id), listCaseEvents(id), listHearings(id), listCaseTasks(id)]);
  return { legalCase, events: events.results, hearings: hearings.results, tasks: tasks.results };
}

export function CaseDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => loadCase(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to="/legal/casos" label="Volver a casos" />
      <ResourceView state={state} errorTitle="No se pudo cargar el caso" onRetry={reload} skeletonClassName="h-96">
        {(view) => <CaseDetail view={view} onChanged={reload} />}
      </ResourceView>
    </>
  );
}

/** Ejecuta una acción y recarga; devuelve si salió bien para que el formulario decida si limpiarse. */
function useCaseAction(onChanged: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<unknown>, fallback: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      return true;
    } catch (err) {
      setError(errorMessage(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

function CaseDetail({ view, onChanged }: { view: CaseView; onChanged: () => void }) {
  const { legalCase } = view;
  const { can } = useAuth();
  const canWrite = can("legal:write");

  return (
    <>
      <PageHeader
        title={`Caso ${legalCase.case_number}`}
        description={
          <>
            {legalCase.case_type} ·{" "}
            {can("customers:read") ? (
              <Link to={`/clientes/${legalCase.customer}/historial`} className="underline underline-offset-2">
                {legalCase.customer_name}
              </Link>
            ) : (
              legalCase.customer_name
            )}{" "}
            · Responsable: {legalCase.responsible_lawyer_name}
          </>
        }
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge label={`Prioridad ${CASE_PRIORITY_LABELS[legalCase.priority].toLowerCase()}`} tone={PRIORITY_TONE[legalCase.priority]} className="px-3 py-1 text-sm" />
            <StatusBadge label={LEGAL_CASE_STATUS_LABELS[legalCase.status]} tone={CASE_STATUS_TONE[legalCase.status]} className="px-3 py-1 text-sm" />
          </div>
        }
      />

      <div className="flex flex-col gap-6">
        {legalCase.description && (
          <Card>
            <h2 className="m-0 mb-2 text-lg font-semibold text-ink">Descripción</h2>
            <p className="m-0 whitespace-pre-line text-sm text-ink">{legalCase.description}</p>
          </Card>
        )}
        <StatusCard legalCase={legalCase} canWrite={canWrite} onChanged={onChanged} />
        <div className="grid gap-6 xl:grid-cols-2">
          <TimelineCard caseId={legalCase.id} events={view.events} canWrite={canWrite} onChanged={onChanged} />
          <div className="flex flex-col gap-6">
            <HearingsCard caseId={legalCase.id} hearings={view.hearings} canWrite={canWrite} onChanged={onChanged} />
            <CaseTasksCard caseId={legalCase.id} tasks={view.tasks} canWrite={canWrite} onChanged={onChanged} />
          </div>
        </div>
        <Card>
          <h2 className="m-0 mb-4 text-lg font-semibold text-ink">Documentos</h2>
          <DocumentsPanel ownerType="case" ownerId={legalCase.id} />
        </Card>
      </div>
    </>
  );
}

function StatusCard({ legalCase, canWrite, onChanged }: { legalCase: LegalCase; canWrite: boolean; onChanged: () => void }) {
  const { busy, error, setError, run } = useCaseAction(onChanged);
  const [confirming, setConfirming] = useState<LegalCaseStatus | null>(null);
  const nextStatuses = VALID_CASE_TRANSITIONS[legalCase.status];

  async function transition(status: LegalCaseStatus) {
    if (await run(() => transitionLegalCase(legalCase.id, status), "No se pudo cambiar el estado.")) setConfirming(null);
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="m-0 text-lg font-semibold text-ink">Cambiar estado</h2>
      {nextStatuses.length === 0 ? (
        <p className="m-0 text-sm text-muted">Este caso llegó a su estado final.</p>
      ) : !canWrite ? (
        <p className="m-0 text-sm text-muted">No tienes permiso para cambiar el estado del caso.</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {nextStatuses.map((status) => {
            const confirm = caseTransitionNeedsConfirmation(status);
            return (
              <Button
                key={status}
                variant={confirm ? "secondary" : "primary"}
                disabled={busy}
                onClick={() => (confirm ? setConfirming(status) : void transition(status))}
              >
                Pasar a: {LEGAL_CASE_STATUS_LABELS[status]}
              </Button>
            );
          })}
        </div>
      )}
      {error && !confirming && (
        <p role="alert" className="form-error m-0">
          {error}
        </p>
      )}
      {confirming && (
        <ConfirmActionDialog
          title={confirming === "archived" ? "Archivar caso" : "Cerrar caso"}
          message={
            confirming === "archived"
              ? `El caso ${legalCase.case_number} quedará archivado de forma definitiva: no podrá reabrirse ni cambiar de estado.`
              : `El caso ${legalCase.case_number} se cerrará. Podrá reactivarse después si hace falta.`
          }
          confirmLabel={confirming === "archived" ? "Archivar" : "Cerrar caso"}
          busyLabel="Guardando..."
          busy={busy}
          error={error}
          onConfirm={() => void transition(confirming)}
          onClose={() => {
            setConfirming(null);
            setError(null);
          }}
        />
      )}
    </Card>
  );
}

interface SectionProps {
  caseId: string;
  canWrite: boolean;
  onChanged: () => void;
}

function TimelineCard({ caseId, events, canWrite, onChanged }: SectionProps & { events: CaseEvent[] }) {
  const { busy, error, run } = useCaseAction(onChanged);
  const [eventType, setEventType] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!eventType.trim()) return;
    if (await run(() => addCaseEvent(caseId, { event_type: eventType.trim(), description: description.trim() }), "No se pudo agregar el evento.")) {
      setEventType("");
      setDescription("");
      setSubmitted(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-ink">
        <MessageSquareText className="size-5 text-muted" aria-hidden="true" />
        Cronología
      </h2>
      {events.length === 0 ? (
        <p className="m-0 text-sm text-muted">Sin eventos todavía.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {events.map((caseEvent) => (
            <li key={caseEvent.id} className="border-l-2 border-line pl-3">
              <p className="m-0 font-semibold text-ink">{caseEventLabel(caseEvent.event_type)}</p>
              {caseEvent.description && <p className="m-0 whitespace-pre-line text-sm text-ink">{caseEventDescription(caseEvent.description)}</p>}
              <p className="m-0 text-xs text-muted">
                {new Date(caseEvent.event_at).toLocaleString("es-EC")}
                {caseEvent.created_by_name && ` · ${caseEvent.created_by_name}`}
              </p>
            </li>
          ))}
        </ol>
      )}
      {canWrite && (
        <form onSubmit={handleAdd} noValidate aria-label="Agregar evento" className="flex flex-col gap-3 border-t border-line pt-4">
          <Field label="Tipo de evento" error={submitted && !eventType.trim() ? "Escribe el tipo de evento." : null}>
            {(control) => <input {...control} required list="case-event-types" value={eventType} onChange={(e) => setEventType(e.target.value)} />}
          </Field>
          <datalist id="case-event-types">
            {EVENT_TYPE_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
          <Field label="Detalle del evento">
            {(control) => <textarea {...control} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
          {error && (
            <p role="alert" className="form-error m-0">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Agregando..." : "Agregar evento"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

const HEARING_ACTIONS: { status: HearingStatus; label: string }[] = [
  { status: "held", label: "Realizada" },
  { status: "postponed", label: "Postergada" },
  { status: "cancelled", label: "Cancelada" },
];

function HearingsCard({ caseId, hearings, canWrite, onChanged }: SectionProps & { hearings: Hearing[] }) {
  const { busy, error, run } = useCaseAction(onChanged);
  const [scheduledAt, setScheduledAt] = useState("");
  const [location, setLocation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const isoDate = localDateTimeToIso(scheduledAt);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!isoDate) return;
    if (await run(() => createHearing({ legal_case: caseId, scheduled_at: isoDate, location: location.trim() }), "No se pudo programar la audiencia.")) {
      setScheduledAt("");
      setLocation("");
      setSubmitted(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-ink">
        <CalendarClock className="size-5 text-muted" aria-hidden="true" />
        Audiencias
      </h2>
      {hearings.length === 0 ? (
        <p className="m-0 text-sm text-muted">Sin audiencias programadas.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {hearings.map((hearing) => {
            const when = new Date(hearing.scheduled_at).toLocaleString("es-EC", { dateStyle: "medium", timeStyle: "short" });
            return (
              <li key={hearing.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                <div>
                  <p className="m-0 font-semibold text-ink">{when}</p>
                  <p className="m-0 text-sm text-muted">{hearing.location || "Lugar por confirmar"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={HEARING_STATUS_LABELS[hearing.status]} tone={HEARING_STATUS_TONE[hearing.status]} />
                  {canWrite &&
                    hearing.status === "scheduled" &&
                    HEARING_ACTIONS.map((action) => (
                      <Button
                        key={action.status}
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Marcar audiencia del ${when} como ${action.label.toLowerCase()}`}
                        onClick={() => void run(() => updateHearing(hearing.id, { status: action.status }), "No se pudo actualizar la audiencia.")}
                      >
                        {action.label}
                      </Button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canWrite && (
        <form onSubmit={handleAdd} noValidate aria-label="Programar audiencia" className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fecha y hora" error={submitted && !isoDate ? "Elige la fecha y hora." : null}>
              {(control) => <input {...control} type="datetime-local" required value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />}
            </Field>
            <Field label="Lugar">
              {(control) => <input {...control} value={location} onChange={(e) => setLocation(e.target.value)} />}
            </Field>
          </div>
          {error && (
            <p role="alert" className="form-error m-0">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Guardando..." : "Programar audiencia"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function CaseTasksCard({ caseId, tasks, canWrite, onChanged }: SectionProps & { tasks: CaseTask[] }) {
  const { busy, error, run } = useCaseAction(onChanged);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!title.trim()) return;
    if (await run(() => createCaseTask({ legal_case: caseId, title: title.trim(), due_date: dueDate || null }), "No se pudo agregar la tarea.")) {
      setTitle("");
      setDueDate("");
      setSubmitted(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-ink">
        <ListTodo className="size-5 text-muted" aria-hidden="true" />
        Tareas del caso
      </h2>
      {tasks.length === 0 ? (
        <p className="m-0 text-sm text-muted">Sin tareas todavía.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {tasks.map((task) => {
            const overdue = isCaseTaskOverdue(task);
            return (
              <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                <div>
                  <p className="m-0 font-semibold text-ink">{task.title}</p>
                  <p className={overdue ? "m-0 text-sm font-medium text-negative" : "m-0 text-sm text-muted"}>
                    {task.due_date ? `${overdue ? "Vencida · " : "Vence "}${task.due_date}` : "Sin fecha límite"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={CASE_TASK_STATUS_LABELS[task.status]} tone={isCaseTaskOpen(task) ? (overdue ? "danger" : "info") : "neutral"} />
                  {canWrite && isCaseTaskOpen(task) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={`Marcar completada: ${task.title}`}
                      onClick={() => void run(() => updateCaseTask(task.id, { status: "completed" }), "No se pudo actualizar la tarea.")}
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      Completar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canWrite && (
        <form onSubmit={handleAdd} noValidate aria-label="Agregar tarea del caso" className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <Field label="Título de la tarea" error={submitted && !title.trim() ? "Escribe el título de la tarea." : null}>
              {(control) => <input {...control} required value={title} onChange={(e) => setTitle(e.target.value)} />}
            </Field>
            <Field label="Fecha límite">
              {(control) => <input {...control} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}
            </Field>
          </div>
          {error && (
            <p role="alert" className="form-error m-0">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Agregando..." : "Agregar tarea"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
