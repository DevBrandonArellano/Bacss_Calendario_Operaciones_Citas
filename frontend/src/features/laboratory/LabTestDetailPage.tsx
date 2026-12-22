import { ArrowRight, ShieldCheck } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmActionDialog } from "@/components/ui/ConfirmActionDialog";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAuth } from "@/features/auth/useAuth";
import { collectSample, getLabResult, getLabTest, recordLabResult, transitionLabTest, validateLabResult } from "@/features/laboratory/api";
import { LAB_STATUS_TONE, labNextStep } from "@/features/laboratory/labRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { LAB_PROCESS_STATUS_LABELS, SAMPLE_STATUS_LABELS, type LabResult, type LabTest } from "@/types/laboratory";

interface LabTestView {
  test: LabTest;
  result: LabResult | null;
  resultError: string | null;
}

/** El valor clínico se pide aparte (permiso `lab_results:read`, acceso auditado). */
async function loadLabTest(id: string): Promise<LabTestView> {
  const test = await getLabTest(id);
  if (!test.result) return { test, result: null, resultError: null };
  try {
    return { test, result: await getLabResult(test.result.id), resultError: null };
  } catch (err) {
    const forbidden = err instanceof ApiError && err.status === 403;
    return { test, result: null, resultError: forbidden ? "No tienes permiso para ver el valor clínico de este resultado." : "No se pudo cargar el resultado." };
  }
}

export function LabTestDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => loadLabTest(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <ResourceView state={state} errorTitle="No se pudo cargar la prueba" onRetry={reload} skeletonClassName="h-96">
      {(view) => <LabTestDetail view={view} onChanged={reload} />}
    </ResourceView>
  );
}

function LabTestDetail({ view, onChanged }: { view: LabTestView; onChanged: () => void }) {
  const { test, result, resultError } = view;
  const { can } = useAuth();
  const step = labNextStep(test.status);
  const allowed = step.kind !== "done" && can(step.permission);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingValidation, setConfirmingValidation] = useState(false);

  /** Devuelve true si salió bien: los formularios solo se limpian en ese caso. */
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      onChanged();
      return true;
    } catch (err) {
      setActionError(errorMessage(err, "No se pudo completar la acción."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <BackLink to={`/laboratorio/pedidos/${test.lab_order}`} label="Volver al pedido" />
      <PageHeader
        title={`${test.test_code} · ${test.test_name}`}
        description={test.patient_name ? `Paciente: ${test.patient_name}` : undefined}
        actions={<StatusBadge label={LAB_PROCESS_STATUS_LABELS[test.status]} tone={LAB_STATUS_TONE[test.status]} className="px-3 py-1 text-sm" />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-lg font-semibold text-ink">Muestra</h2>
          {test.sample ? (
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Tipo</dt>
              <dd className="m-0 text-ink">{test.sample.sample_type}</dd>
              <dt className="text-muted">Estado</dt>
              <dd className="m-0 text-ink">{SAMPLE_STATUS_LABELS[test.sample.status]}</dd>
              {test.sample.collected_at && (
                <>
                  <dt className="text-muted">Tomada</dt>
                  <dd className="m-0 text-ink">{new Date(test.sample.collected_at).toLocaleString("es-EC")}</dd>
                </>
              )}
            </dl>
          ) : (
            <p className="m-0 text-sm text-muted">Todavía no se registra la muestra.</p>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-lg font-semibold text-ink">Resultado</h2>
          {resultError && (
            <p role="alert" className="form-error m-0">
              {resultError}
            </p>
          )}
          {result ? (
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Valor</dt>
              <dd className="m-0 text-base font-semibold text-ink">
                {result.result_value} {result.unit}
              </dd>
              {result.reference_range && (
                <>
                  <dt className="text-muted">Referencia</dt>
                  <dd className="m-0 text-ink">{result.reference_range}</dd>
                </>
              )}
              {result.observations && (
                <>
                  <dt className="text-muted">Observaciones</dt>
                  <dd className="m-0 whitespace-pre-line text-ink">{result.observations}</dd>
                </>
              )}
              {result.validated_at && (
                <>
                  <dt className="text-muted">Validado</dt>
                  <dd className="m-0 text-ink">{new Date(result.validated_at).toLocaleString("es-EC")}</dd>
                </>
              )}
            </dl>
          ) : (
            !resultError && <p className="m-0 text-sm text-muted">Sin resultado registrado todavía.</p>
          )}
        </Card>
      </div>

      <Card className="mt-6 flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Siguiente paso</h2>
        {step.kind === "done" ? (
          <p className="m-0 text-sm text-muted">Esta prueba llegó a su estado final.</p>
        ) : !allowed ? (
          <p className="m-0 text-sm text-muted">
            {step.label}. {step.kind === "validate" ? "Solo quien tiene permiso para validar resultados clínicos puede hacerlo." : "No tienes permiso para avanzar esta prueba."}
          </p>
        ) : step.kind === "transition" ? (
          <div>
            <Button variant="primary" disabled={busy} onClick={() => void run(() => transitionLabTest(test.id, step.to))}>
              <ArrowRight className="size-4" aria-hidden="true" />
              {step.label}
            </Button>
          </div>
        ) : step.kind === "validate" ? (
          <div>
            <Button variant="primary" disabled={busy} onClick={() => setConfirmingValidation(true)}>
              <ShieldCheck className="size-4" aria-hidden="true" />
              {step.label}
            </Button>
          </div>
        ) : step.kind === "collect_sample" ? (
          <CollectSampleForm busy={busy} onSubmit={(sampleType) => run(() => collectSample(test.id, { sample_type: sampleType }))} />
        ) : (
          <RecordResultForm busy={busy} onSubmit={(payload) => run(() => recordLabResult(test.id, payload))} />
        )}
        {actionError && !confirmingValidation && (
          <p role="alert" className="form-error m-0">
            {actionError}
          </p>
        )}
      </Card>

      {confirmingValidation && (
        <ConfirmActionDialog
          title="Validar resultado"
          message={`Vas a validar el resultado de ${test.test_name}${test.patient_name ? ` de ${test.patient_name}` : ""}. Queda registrado a tu nombre en la auditoría y habilita su entrega.`}
          confirmLabel="Validar"
          busyLabel="Validando..."
          busy={busy}
          error={actionError}
          onConfirm={() => void run(() => validateLabResult(test.id)).then((ok) => ok && setConfirmingValidation(false))}
          onClose={() => {
            setConfirmingValidation(false);
            setActionError(null);
          }}
        />
      )}
    </>
  );
}

function CollectSampleForm({ busy, onSubmit }: { busy: boolean; onSubmit: (sampleType: string) => Promise<boolean> }) {
  const [sampleType, setSampleType] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!sampleType.trim()) return;
    if (await onSubmit(sampleType.trim())) setSampleType("");
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Registrar muestra" className="flex flex-wrap items-end gap-3">
      <div className="w-72">
        <Field label="Tipo de muestra" hint="Por ejemplo: sangre venosa, orina." error={submitted && !sampleType.trim() ? "Escribe el tipo de muestra." : null}>
          {(control) => <input {...control} required value={sampleType} onChange={(e) => setSampleType(e.target.value)} />}
        </Field>
      </div>
      <Button variant="primary" type="submit" disabled={busy} className="mb-6">
        {busy ? "Guardando..." : "Registrar muestra"}
      </Button>
    </form>
  );
}

interface ResultPayload {
  result_value: string;
  unit: string;
  reference_range: string;
  observations: string;
}

const EMPTY_RESULT: ResultPayload = { result_value: "", unit: "", reference_range: "", observations: "" };

function RecordResultForm({ busy, onSubmit }: { busy: boolean; onSubmit: (payload: ResultPayload) => Promise<boolean> }) {
  const [form, setForm] = useState<ResultPayload>(EMPTY_RESULT);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!form.result_value.trim()) return;
    const trimmed = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()])) as unknown as ResultPayload;
    if (await onSubmit(trimmed)) setForm(EMPTY_RESULT);
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Registrar resultado" className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Valor" error={submitted && !form.result_value.trim() ? "Escribe el valor del resultado." : null}>
          {(control) => <input {...control} required value={form.result_value} onChange={(e) => setForm({ ...form, result_value: e.target.value })} />}
        </Field>
        <Field label="Unidad">
          {(control) => <input {...control} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />}
        </Field>
        <Field label="Rango de referencia">
          {(control) => <input {...control} value={form.reference_range} onChange={(e) => setForm({ ...form, reference_range: e.target.value })} />}
        </Field>
      </div>
      <Field label="Observaciones">
        {(control) => <textarea {...control} rows={2} value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} />}
      </Field>
      <div>
        <Button variant="primary" type="submit" disabled={busy}>
          {busy ? "Guardando..." : "Registrar resultado"}
        </Button>
      </div>
    </form>
  );
}
