import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { listBranches } from "@/features/branches/api";
import { createService, getService, updateService } from "@/features/services/api";
import { validateServiceForm, type ServiceFormErrors } from "@/features/services/serviceValidation";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { fetchAllPages } from "@/lib/pagination";
import type { Branch } from "@/types/branch";
import type { Service, ServiceInput, ServiceStatus } from "@/types/service";

const LIST_PATH = "/servicios";

export function ServiceFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(async () => {
    const [service, branches] = await Promise.all([
      mode === "edit" && id ? getService(id) : Promise.resolve(null),
      fetchAllPages((page) => listBranches({ page })),
    ]);
    return { service, branches: branches.results };
  }, [mode, id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <PageHeader title={mode === "create" ? "Nuevo servicio" : "Editar servicio"} />
      <ResourceView state={state} errorTitle="No se pudo cargar el formulario" onRetry={reload} skeletonClassName="h-96">
        {(data) => <ServiceForm key={data.service?.id ?? "new"} mode={mode} {...data} />}
      </ResourceView>
    </>
  );
}

interface ServiceFormProps {
  mode: "create" | "edit";
  service: Service | null;
  branches: Branch[];
}

function ServiceForm({ mode, service, branches }: ServiceFormProps) {
  const navigate = useNavigate();
  const [form, setForm] = useState<ServiceInput>({
    name: service?.name ?? "",
    category: service?.category ?? "",
    duration_minutes: service?.duration_minutes ?? 30,
    price: service?.price ?? "0.00",
    status: service?.status ?? "active",
    branches: service?.branches ?? [],
  });
  const [errors, setErrors] = useState<ServiceFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update<K extends keyof ServiceInput>(field: K, value: ServiceInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function toggleBranch(branchId: string) {
    update("branches", form.branches.includes(branchId) ? form.branches.filter((b) => b !== branchId) : [...form.branches, branchId]);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateServiceForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;

    setSaving(true);
    setServerError(null);
    const payload = { ...form, name: form.name.trim(), category: form.category.trim() };
    try {
      if (service) await updateService(service.id, payload);
      else await createService(payload);
      navigate(LIST_PATH);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo guardar el servicio."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.name}>
            {(control) => <input {...control} required value={form.name} onChange={(e) => update("name", e.target.value)} />}
          </Field>
          <Field label="Categoría" hint="Opcional. Agrupa servicios parecidos.">
            {(control) => <input {...control} value={form.category} onChange={(e) => update("category", e.target.value)} />}
          </Field>
          <Field label="Duración (minutos)" error={errors.duration_minutes} hint="Lo que ocupa cada cita en la agenda.">
            {(control) => (
              <input
                {...control}
                type="number"
                inputMode="numeric"
                min={1}
                step={5}
                required
                value={form.duration_minutes}
                onChange={(e) => update("duration_minutes", Number(e.target.value))}
              />
            )}
          </Field>
          <Field label="Precio" error={errors.price}>
            {(control) => (
              <input {...control} type="number" inputMode="decimal" min={0} step="0.01" required value={form.price} onChange={(e) => update("price", e.target.value)} />
            )}
          </Field>
          <Field label="Estado" hint="Un servicio inactivo no se ofrece para nuevas citas.">
            {(control) => (
              <select {...control} value={form.status} onChange={(e) => update("status", e.target.value as ServiceStatus)}>
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
              </select>
            )}
          </Field>
        </div>
      </Card>

      {branches.length > 0 && (
        <Card>
          <fieldset className="m-0 border-0 p-0">
            <legend className="p-0 text-lg font-semibold text-ink">Sucursales donde se ofrece</legend>
            <p className="mt-1 mb-3 text-sm text-muted">
              {form.branches.length === 0 ? "Sin marcar ninguna, se ofrece en todas las sucursales." : "Solo se ofrece en las sucursales marcadas."}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {branches.map((branch) => (
                <label
                  key={branch.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                >
                  <input type="checkbox" className="size-4 min-h-0" checked={form.branches.includes(branch.id)} onChange={() => toggleBranch(branch.id)} />
                  {branch.name}
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      )}

      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : mode === "create" ? "Crear servicio" : "Guardar cambios"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
