import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { listBranches } from "@/features/branches/api";
import { createEmployee, getEmployee, setEmployeeServices, updateEmployee } from "@/features/employees/api";
import { listServices } from "@/features/services/api";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import { MAX_PAGE_SIZE, fetchAllPages } from "@/lib/pagination";
import type { Branch } from "@/types/branch";
import type { Employee, EmployeeInput, Service } from "@/types/service";

const LIST_PATH = "/profesionales";

interface FormData {
  employee: Employee | null;
  branches: Branch[];
  services: Service[];
}

export function EmployeeFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(async (): Promise<FormData> => {
    const [employee, branches, services] = await Promise.all([
      mode === "edit" && id ? getEmployee(id) : Promise.resolve(null),
      fetchAllPages((page) => listBranches({ page })),
      // Todas las páginas: con solo la primera, un servicio más allá del n.º 20 no se podía asignar.
      fetchAllPages((page) => listServices({ page, page_size: MAX_PAGE_SIZE, ordering: "name" })),
    ]);
    return { employee, branches: branches.results, services: services.results };
  }, [mode, id]);
  const [state, reload] = useAsyncResource(loader);
  const title = mode === "create" ? "Nuevo profesional" : "Editar profesional";

  return (
    <>
      <PageHeader title={title} description="Los datos que la agenda usa para ofrecer y asignar citas." />
      <ResourceView state={state} errorTitle="No se pudo cargar el formulario" onRetry={reload} skeletonClassName="h-96">
        {(data) => <EmployeeForm key={data.employee?.id ?? "new"} mode={mode} {...data} />}
      </ResourceView>
    </>
  );
}

interface EmployeeFormProps extends FormData {
  mode: "create" | "edit";
}

function EmployeeForm({ mode, employee, branches, services }: EmployeeFormProps) {
  const navigate = useNavigate();
  const [form, setForm] = useState<EmployeeInput>({
    user: employee?.user ?? null,
    branch: employee?.branch ?? null,
    first_name: employee?.first_name ?? "",
    last_name: employee?.last_name ?? "",
    specialty: employee?.specialty ?? "",
    is_active: employee?.is_active ?? true,
    services: employee?.services ?? [],
  });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstNameError = submitted && !form.first_name.trim() ? "Escribe el nombre." : null;
  const lastNameError = submitted && !form.last_name.trim() ? "Escribe el apellido." : null;

  function update<K extends keyof EmployeeInput>(field: K, value: EmployeeInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function toggleService(serviceId: string) {
    update("services", form.services.includes(serviceId) ? form.services.filter((s) => s !== serviceId) : [...form.services, serviceId]);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!form.first_name.trim() || !form.last_name.trim() || saving) return;

    setSaving(true);
    setError(null);
    const { services: serviceIds, ...fields } = form;
    const payload = { ...fields, first_name: fields.first_name.trim(), last_name: fields.last_name.trim(), specialty: fields.specialty.trim() };
    try {
      const saved = employee ? await updateEmployee(employee.id, payload) : await createEmployee(payload);
      await setEmployeeServices(saved.id, serviceIds);
      navigate(LIST_PATH);
    } catch (err) {
      setError(errorMessage(err, "No se pudo guardar el profesional."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Datos del profesional</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={firstNameError}>
            {(control) => <input {...control} required autoComplete="off" value={form.first_name} onChange={(e) => update("first_name", e.target.value)} />}
          </Field>
          <Field label="Apellido" error={lastNameError}>
            {(control) => <input {...control} required autoComplete="off" value={form.last_name} onChange={(e) => update("last_name", e.target.value)} />}
          </Field>
          <Field label="Especialidad" hint="Opcional. Se muestra en la agenda junto al nombre.">
            {(control) => <input {...control} value={form.specialty} onChange={(e) => update("specialty", e.target.value)} />}
          </Field>
          <Field label="Sucursal" hint="Sin sucursal fija puede atender en cualquiera.">
            {(control) => (
              <select {...control} value={form.branch ?? ""} onChange={(e) => update("branch", e.target.value || null)}>
                <option value="">Sin sucursal fija</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                    {branch.is_active ? "" : " (inactiva)"}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 min-h-0" checked={form.is_active} onChange={(e) => update("is_active", e.target.checked)} />
          Activo · un profesional inactivo no aparece en la agenda ni recibe citas nuevas
        </label>
      </Card>

      <Card className="flex flex-col gap-3">
        <fieldset className="m-0 border-0 p-0">
          <legend className="p-0 text-lg font-semibold text-ink">Servicios que puede prestar</legend>
          <p className="mt-1 mb-3 text-sm text-muted">Solo se le ofrecerán citas de los servicios marcados.</p>
          {services.length === 0 ? (
            <p className="m-0 text-sm text-muted">
              Aún no hay servicios. <Link to="/servicios/nuevo">Crea uno</Link> y vuelve para asignarlo.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {services.map((service) => (
                <label
                  key={service.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
                >
                  <input type="checkbox" className="size-4 min-h-0" checked={form.services.includes(service.id)} onChange={() => toggleService(service.id)} />
                  <span className="flex-1">{service.name}</span>
                  <span className="text-muted">{service.duration_minutes} min</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </Card>

      {error && (
        <p role="alert" className="form-error m-0">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : mode === "create" ? "Crear profesional" : "Guardar cambios"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
