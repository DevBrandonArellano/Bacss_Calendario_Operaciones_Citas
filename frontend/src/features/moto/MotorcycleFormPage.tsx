import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { CustomerPicker, type PickedCustomer } from "@/features/appointments/CustomerPicker";
import { createMotorcycle, getMotorcycle, updateMotorcycle } from "@/features/moto/api";
import { normalizePlate, validateMotorcycle, type MotorcycleErrors } from "@/features/moto/motoRules";
import { useAuth } from "@/features/auth/useAuth";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { errorMessage } from "@/lib/errors";
import type { Motorcycle, MotorcycleInput } from "@/types/moto";

const LIST_PATH = "/motos";

export function MotorcycleFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const loader = useCallback(() => (mode === "edit" && id ? getMotorcycle(id) : Promise.resolve(null)), [mode, id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to={LIST_PATH} label="Volver a motos" />
      <PageHeader title={mode === "create" ? "Nueva moto" : "Editar moto"} />
      <ResourceView state={state} errorTitle="No se pudo cargar la moto" onRetry={reload} skeletonClassName="h-96">
        {(motorcycle) => <MotorcycleForm key={motorcycle?.id ?? "new"} motorcycle={motorcycle} />}
      </ResourceView>
    </>
  );
}

function initialForm(motorcycle: Motorcycle | null, customerId: string | null): MotorcycleInput {
  return {
    customer: motorcycle?.customer ?? customerId ?? "",
    plate: motorcycle?.plate ?? "",
    brand: motorcycle?.brand ?? "",
    model: motorcycle?.model ?? "",
    year: motorcycle?.year ?? null,
    color: motorcycle?.color ?? "",
    vin: motorcycle?.vin ?? "",
    engine_number: motorcycle?.engine_number ?? "",
    mileage: motorcycle?.mileage ?? 0,
    purchase_date: motorcycle?.purchase_date ?? null,
    notes: motorcycle?.notes ?? "",
  };
}

function MotorcycleForm({ motorcycle }: { motorcycle: Motorcycle | null }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  // `?customer=&customerName=` permite registrar la moto desde la ficha del cliente.
  const [params] = useSearchParams();
  const presetId = params.get("customer");
  const [owner, setOwner] = useState<PickedCustomer | null>(() => {
    if (motorcycle) return { id: motorcycle.customer, label: motorcycle.customer_name };
    return presetId ? { id: presetId, label: params.get("customerName") ?? "Cliente seleccionado" } : null;
  });
  const [form, setForm] = useState<MotorcycleInput>(() => initialForm(motorcycle, presetId));
  const [errors, setErrors] = useState<MotorcycleErrors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  function update<K extends keyof MotorcycleInput>(field: K, value: MotorcycleInput[K]) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const payload: MotorcycleInput = {
      ...form,
      customer: owner?.id ?? "",
      plate: normalizePlate(form.plate),
      brand: form.brand.trim(),
      model: form.model.trim(),
      color: form.color.trim(),
      vin: form.vin.trim().toUpperCase(),
      engine_number: form.engine_number.trim(),
      notes: form.notes.trim(),
    };
    const found = validateMotorcycle(payload);
    setErrors(found);
    if (Object.keys(found).length > 0 || saving) return;

    setSaving(true);
    setServerError(null);
    try {
      const saved = motorcycle ? await updateMotorcycle(motorcycle.id, payload) : await createMotorcycle(payload);
      navigate(`${LIST_PATH}/${saved.id}/historial`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo guardar la moto."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Dueño</h2>
        <CustomerPicker value={owner} onChange={setOwner} error={errors.customer} canRegister={can("customers:write")} />
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Vehículo</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Placa" error={errors.plate}>
            {(control) => <input {...control} required autoComplete="off" className="uppercase" value={form.plate} onChange={(e) => update("plate", e.target.value)} />}
          </Field>
          <Field label="Marca" error={errors.brand}>
            {(control) => <input {...control} required value={form.brand} onChange={(e) => update("brand", e.target.value)} />}
          </Field>
          <Field label="Modelo" error={errors.model}>
            {(control) => <input {...control} required value={form.model} onChange={(e) => update("model", e.target.value)} />}
          </Field>
          <Field label="Año" error={errors.year}>
            {(control) => (
              <input {...control} type="number" inputMode="numeric" value={form.year ?? ""} onChange={(e) => update("year", e.target.value ? Number(e.target.value) : null)} />
            )}
          </Field>
          <Field label="Color">
            {(control) => <input {...control} value={form.color} onChange={(e) => update("color", e.target.value)} />}
          </Field>
          <Field label="Kilometraje" error={errors.mileage}>
            {(control) => <input {...control} type="number" inputMode="numeric" min="0" value={form.mileage} onChange={(e) => update("mileage", Number(e.target.value))} />}
          </Field>
          <Field label="VIN / chasis">
            {(control) => <input {...control} autoComplete="off" className="uppercase" value={form.vin} onChange={(e) => update("vin", e.target.value)} />}
          </Field>
          <Field label="Número de motor">
            {(control) => <input {...control} autoComplete="off" value={form.engine_number} onChange={(e) => update("engine_number", e.target.value)} />}
          </Field>
          <Field label="Fecha de compra">
            {(control) => <input {...control} type="date" value={form.purchase_date ?? ""} onChange={(e) => update("purchase_date", e.target.value || null)} />}
          </Field>
        </div>
        <Field label="Notas">
          {(control) => <textarea {...control} rows={3} value={form.notes} onChange={(e) => update("notes", e.target.value)} />}
        </Field>
      </Card>

      {serverError && (
        <p role="alert" className="form-error m-0">
          {serverError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : motorcycle ? "Guardar cambios" : "Registrar moto"}
        </Button>
        <Link to={LIST_PATH} className={buttonStyles()}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
