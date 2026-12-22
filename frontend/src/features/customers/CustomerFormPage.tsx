import { useCallback, useId, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { createCustomer, getCustomer, updateCustomer } from "@/features/customers/api";
import { validateCustomerForm, type CustomerFormErrors } from "@/features/customers/customerValidation";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import type { Customer, CustomerInput, CustomerStatus } from "@/types/customer";

const LIST_PATH = "/clientes";
const DOCUMENT_TYPE_SUGGESTIONS = ["Cédula", "RUC", "Pasaporte"];

export function CustomerFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(() => (mode === "edit" && id ? getCustomer(id) : Promise.resolve(null)), [mode, id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title={mode === "create" ? "Nuevo cliente" : "Editar cliente"} />
      <ResourceView state={state} errorTitle="No se pudo cargar el cliente" onRetry={reload} skeletonClassName="h-96">
        {(customer) => <CustomerForm key={customer?.id ?? "new"} mode={mode} customer={customer} />}
      </ResourceView>
    </>
  );
}

function initialForm(customer: Customer | null): CustomerInput {
  return {
    branch: customer?.branch ?? null,
    first_name: customer?.first_name ?? "",
    last_name: customer?.last_name ?? "",
    document_type: customer?.document_type ?? "",
    document_number: customer?.document_number ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    address: customer?.address ?? "",
    birth_date: customer?.birth_date ?? null,
    notes: customer?.notes ?? "",
    status: customer?.status ?? "active",
  };
}

function trimmed(form: CustomerInput): CustomerInput {
  const text = (value: string) => value.trim();
  return {
    ...form,
    first_name: text(form.first_name),
    last_name: text(form.last_name),
    document_type: text(form.document_type),
    document_number: text(form.document_number),
    phone: text(form.phone),
    email: text(form.email),
    address: text(form.address),
    notes: text(form.notes),
  };
}

function CustomerForm({ mode, customer }: { mode: "create" | "edit"; customer: Customer | null }) {
  const navigate = useNavigate();
  const documentTypesId = useId();
  const [form, setForm] = useState<CustomerInput>(() => initialForm(customer));
  const [errors, setErrors] = useState<CustomerFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update<K extends keyof CustomerInput>(field: K, value: CustomerInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const payload = trimmed(form);
    const found = validateCustomerForm(payload);
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;

    setSaving(true);
    setServerError(null);
    try {
      const saved = customer ? await updateCustomer(customer.id, payload) : await createCustomer(payload);
      navigate(mode === "create" ? `${LIST_PATH}/${saved.id}/historial` : LIST_PATH);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo guardar el cliente."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Datos personales</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.first_name}>
            {(control) => <input {...control} required autoComplete="off" value={form.first_name} onChange={(e) => update("first_name", e.target.value)} />}
          </Field>
          <Field label="Apellido" error={errors.last_name}>
            {(control) => <input {...control} required autoComplete="off" value={form.last_name} onChange={(e) => update("last_name", e.target.value)} />}
          </Field>
          <Field label="Tipo de documento" hint="Por ejemplo: Cédula, RUC o Pasaporte.">
            {(control) => (
              <>
                <input {...control} list={documentTypesId} value={form.document_type} onChange={(e) => update("document_type", e.target.value)} />
                <datalist id={documentTypesId}>
                  {DOCUMENT_TYPE_SUGGESTIONS.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Número de documento">
            {(control) => <input {...control} autoComplete="off" value={form.document_number} onChange={(e) => update("document_number", e.target.value)} />}
          </Field>
          <Field label="Fecha de nacimiento" error={errors.birth_date}>
            {(control) => <input {...control} type="date" value={form.birth_date ?? ""} onChange={(e) => update("birth_date", e.target.value || null)} />}
          </Field>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Contacto</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Teléfono" hint="Se usa para recordatorios.">
            {(control) => <input {...control} type="tel" autoComplete="off" value={form.phone} onChange={(e) => update("phone", e.target.value)} />}
          </Field>
          <Field label="Email" error={errors.email}>
            {(control) => <input {...control} type="email" autoComplete="off" value={form.email} onChange={(e) => update("email", e.target.value)} />}
          </Field>
        </div>
        <Field label="Dirección">
          {(control) => <input {...control} value={form.address} onChange={(e) => update("address", e.target.value)} />}
        </Field>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Otros</h2>
        <Field label="Observaciones" hint="Visible para el equipo, no para el cliente.">
          {(control) => <textarea {...control} rows={3} value={form.notes} onChange={(e) => update("notes", e.target.value)} />}
        </Field>
        <div className="max-w-xs">
          <Field label="Estado">
            {(control) => (
              <select {...control} value={form.status} onChange={(e) => update("status", e.target.value as CustomerStatus)}>
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
              </select>
            )}
          </Field>
        </div>
      </Card>

      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : mode === "create" ? "Crear cliente" : "Guardar cambios"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
