import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { CustomerPicker, type PickedCustomer } from "@/features/appointments/CustomerPicker";
import { createPatient, getPatient, updatePatient } from "@/features/laboratory/api";
import { validatePatient, type PatientErrors } from "@/features/laboratory/labRules";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { toISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { PATIENT_SEX_LABELS, type Patient, type PatientInput, type PatientSex } from "@/types/laboratory";

const LIST_PATH = "/laboratorio/pacientes";
const SEX_OPTIONS: PatientSex[] = ["female", "male", "other"];

export function PatientFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(() => (mode === "edit" && id ? getPatient(id) : Promise.resolve(null)), [mode, id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to={LIST_PATH} label="Volver a pacientes" />
      <PageHeader title={mode === "create" ? "Nuevo paciente" : "Editar paciente"} />
      <ResourceView state={state} errorTitle="No se pudo cargar el paciente" onRetry={reload} skeletonClassName="h-96">
        {(patient) => <PatientForm key={patient?.id ?? "new"} patient={patient} />}
      </ResourceView>
    </>
  );
}

function initialForm(patient: Patient | null): PatientInput {
  return {
    customer: patient?.customer ?? null,
    first_name: patient?.first_name ?? "",
    last_name: patient?.last_name ?? "",
    document_number: patient?.document_number ?? "",
    birth_date: patient?.birth_date ?? null,
    sex: patient?.sex ?? "",
    medical_notes: patient?.medical_notes ?? "",
  };
}

function PatientForm({ patient }: { patient: Patient | null }) {
  const navigate = useNavigate();
  const [form, setForm] = useState<PatientInput>(() => initialForm(patient));
  const [linkedCustomer, setLinkedCustomer] = useState<PickedCustomer | null>(() =>
    patient?.customer ? { id: patient.customer, label: patient.customer_name ?? "Cliente vinculado" } : null
  );
  const [errors, setErrors] = useState<PatientErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update<K extends keyof PatientInput>(field: K, value: PatientInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const payload: PatientInput = {
      ...form,
      customer: linkedCustomer?.id ?? null,
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      document_number: form.document_number.trim(),
      medical_notes: form.medical_notes.trim(),
    };
    const found = validatePatient(payload, toISODate(new Date()));
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      if (patient) await updatePatient(patient.id, payload);
      else await createPatient(payload);
      navigate(LIST_PATH);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo guardar el paciente."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Datos del paciente</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.first_name}>
            {(control) => <input {...control} required autoComplete="off" value={form.first_name} onChange={(e) => update("first_name", e.target.value)} />}
          </Field>
          <Field label="Apellido" error={errors.last_name}>
            {(control) => <input {...control} required autoComplete="off" value={form.last_name} onChange={(e) => update("last_name", e.target.value)} />}
          </Field>
          <Field label="Documento">
            {(control) => <input {...control} autoComplete="off" value={form.document_number} onChange={(e) => update("document_number", e.target.value)} />}
          </Field>
          <Field label="Fecha de nacimiento" error={errors.birth_date}>
            {(control) => <input {...control} type="date" value={form.birth_date ?? ""} onChange={(e) => update("birth_date", e.target.value || null)} />}
          </Field>
          <Field label="Sexo">
            {(control) => (
              <select {...control} value={form.sex} onChange={(e) => update("sex", e.target.value as PatientSex | "")}>
                <option value="">Sin especificar</option>
                {SEX_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {PATIENT_SEX_LABELS[option]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Cliente que paga (opcional)</h2>
        <p className="m-0 text-sm text-muted">Vincúlalo si el paciente o quien lo trae ya es cliente; así sus citas y pagos quedan juntos.</p>
        <CustomerPicker value={linkedCustomer} onChange={setLinkedCustomer} canRegister={false} />
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Notas médicas</h2>
        <Field label="Notas médicas" hint="Dato sensible: visible solo para el personal del laboratorio.">
          {(control) => <textarea {...control} rows={4} value={form.medical_notes} onChange={(e) => update("medical_notes", e.target.value)} />}
        </Field>
      </Card>

      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : patient ? "Guardar cambios" : "Registrar paciente"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
