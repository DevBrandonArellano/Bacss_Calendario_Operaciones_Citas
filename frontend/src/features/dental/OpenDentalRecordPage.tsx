import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { CustomerPicker, type PickedCustomer } from "@/features/appointments/CustomerPicker";
import { openDentalRecord } from "@/features/dental/api";
import { ClinicalProfileFields } from "@/features/dental/ClinicalProfileFields";
import { changedProfileFields } from "@/features/dental/dentalRules";
import { DENTAL_PATIENTS_PATH } from "@/features/dental/DentalPatientListPage";
import { errorMessage } from "@/lib/errors";
import { EMPTY_CLINICAL_PROFILE, type ClinicalProfile } from "@/types/dental";

export function OpenDentalRecordPage() {
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [profile, setProfile] = useState<ClinicalProfile>(EMPTY_CLINICAL_PROFILE);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!customer) {
      setCustomerError("Elige al paciente.");
      return;
    }
    if (saving) return;
    setSaving(true);
    setServerError(null);
    try {
      const record = await openDentalRecord({
        customer: customer.id,
        profile: changedProfileFields(EMPTY_CLINICAL_PROFILE, profile),
      });
      navigate(`${DENTAL_PATIENTS_PATH}/${record.id}`);
    } catch (err) {
      setServerError(errorMessage(err, "No se pudo abrir el expediente."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <BackLink to={DENTAL_PATIENTS_PATH} label="Volver a pacientes" />
      <PageHeader
        title="Abrir expediente"
        description="Crea la historia clínica odontológica de un paciente. El número de historia se asigna solo."
      />
      <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 text-lg font-semibold text-ink">Paciente</h2>
          <p className="m-0 text-sm text-muted">Si el paciente aún no está registrado, la recepción lo registra en Clientes.</p>
          <CustomerPicker
            value={customer}
            error={customerError}
            canRegister={false}
            onChange={(picked) => {
              setCustomer(picked);
              setCustomerError(null);
            }}
          />
        </Card>

        <ClinicalProfileFields value={profile} onChange={(field, value) => setProfile((prev) => ({ ...prev, [field]: value }))} />

        {serverError && (
          <p role="alert" className="form-error m-0">
            {serverError}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button variant="primary" type="submit" disabled={saving}>
            {saving ? "Abriendo..." : "Abrir expediente"}
          </Button>
          <Link to={DENTAL_PATIENTS_PATH} className={buttonStyles()}>
            Cancelar
          </Link>
        </div>
      </form>
    </>
  );
}
