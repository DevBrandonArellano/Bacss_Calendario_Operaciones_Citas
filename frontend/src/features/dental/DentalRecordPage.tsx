import { TriangleAlert } from "lucide-react";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "react-router-dom";

import { BackLink } from "@/components/ui/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { ResourceView } from "@/components/ui/ResourceView";
import { TabPanel, Tabs, type TabItem } from "@/components/ui/Tabs";
import { useAuth } from "@/features/auth/useAuth";
import { getDentalRecord, updateClinicalProfile } from "@/features/dental/api";
import { ClinicalProfileFields } from "@/features/dental/ClinicalProfileFields";
import { DENTAL_PATIENTS_PATH } from "@/features/dental/DentalPatientListPage";
import { ageInYears, changedProfileFields, isMinor } from "@/features/dental/dentalRules";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { formatDateEs, parseISODate, toISODate } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { CLINICAL_SEX_LABELS, type ClinicalProfile, type DentalRecord } from "@/types/dental";

const TAB_PREFIX = "ficha";

export function DentalRecordPage() {
  const { id = "" } = useParams<{ id: string }>();
  const loader = useCallback(() => getDentalRecord(id), [id]);
  const [state, reload] = useAsyncResource(loader);

  return (
    <>
      <BackLink to={DENTAL_PATIENTS_PATH} label="Volver a pacientes" />
      <ResourceView state={state} errorTitle="No se pudo abrir el expediente" onRetry={reload} skeletonClassName="h-96">
        {(record) => <RecordView key={record.id} initial={record} />}
      </ResourceView>
    </>
  );
}

function RecordView({ initial }: { initial: DentalRecord }) {
  const { can } = useAuth();
  const [record, setRecord] = useState(initial);
  const today = toISODate(new Date());
  const tabs: TabItem[] = [
    { id: "summary", label: "Resumen" },
    { id: "history", label: "Antecedentes" },
    ...(can("dental_images:read") ? [{ id: "documents", label: "Documentos" }] : []),
  ];
  const [active, setActive] = useState("summary");
  const age = ageInYears(record.birth_date, today);

  return (
    <>
      <PageHeader
        title={record.customer_name}
        description={[`HC ${record.clinical_record_number}`, record.document_number && `Cédula ${record.document_number}`, age !== null && `${age} años`]
          .filter(Boolean)
          .join(" · ")}
      />
      {record.profile.allergies && (
        <div role="note" aria-label="Alergias" className="mb-4 flex items-start gap-3 rounded-xl bg-negative-soft p-4 text-negative">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="m-0 font-semibold">Alergias: {record.profile.allergies}</p>
        </div>
      )}

      <Tabs idPrefix={TAB_PREFIX} label="Ficha del paciente" tabs={tabs} active={active} onChange={setActive} />
      <TabPanel idPrefix={TAB_PREFIX} tabId={active}>
        {active === "summary" && <SummaryTab record={record} />}
        {active === "history" && (
          <HistoryTab record={record} minor={isMinor(record.birth_date, today)} canEdit={can("dental_records:write")} onSaved={setRecord} />
        )}
        {active === "documents" && <DocumentsPanel ownerType="dental_record" ownerId={record.id} />}
      </TabPanel>
    </>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 text-ink">{children || "—"}</dd>
    </div>
  );
}

function SummaryTab({ record }: { record: DentalRecord }) {
  const { profile } = record;
  const contact = [profile.emergency_contact_name, profile.emergency_contact_relationship, profile.emergency_contact_phone].filter(Boolean).join(" · ");
  const representative = [profile.legal_representative_name, profile.legal_representative_relationship, profile.legal_representative_document].filter(Boolean).join(" · ");

  return (
    <Card>
      <dl className="m-0 grid gap-4 sm:grid-cols-2">
        <Item label="Fecha de nacimiento">{record.birth_date && formatDateEs(parseISODate(record.birth_date))}</Item>
        <Item label="Sexo">{profile.sex && CLINICAL_SEX_LABELS[profile.sex]}</Item>
        <Item label="Medicación actual">{profile.current_medication}</Item>
        <Item label="Expediente abierto">
          {formatDateEs(new Date(record.opened_at))}
          {record.opened_branch_name && ` · ${record.opened_branch_name}`}
        </Item>
        <Item label="Contacto de emergencia">{contact}</Item>
        <Item label="Representante legal">{representative}</Item>
      </dl>
    </Card>
  );
}

interface HistoryTabProps {
  record: DentalRecord;
  minor: boolean;
  canEdit: boolean;
  onSaved: (record: DentalRecord) => void;
}

function HistoryTab({ record, minor, canEdit, onSaved }: HistoryTabProps) {
  const [form, setForm] = useState<ClinicalProfile>(record.profile);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (!canEdit) {
    const { profile } = record;
    return (
      <Card>
        <dl className="m-0 grid gap-4">
          <Item label="Alergias">{profile.allergies}</Item>
          <Item label="Antecedentes personales">{profile.personal_history}</Item>
          <Item label="Antecedentes familiares">{profile.family_history}</Item>
        </dl>
      </Card>
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const changes = changedProfileFields(record.profile, form);
    if (Object.keys(changes).length === 0) {
      setStatus({ kind: "ok", text: "No hay cambios por guardar." });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const updated = await updateClinicalProfile(record.id, changes);
      onSaved(updated);
      setForm(updated.profile);
      setStatus({ kind: "ok", text: "Antecedentes guardados." });
    } catch (err) {
      setStatus({ kind: "error", text: errorMessage(err, "No se pudieron guardar los antecedentes.") });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex max-w-3xl flex-col gap-6">
      <ClinicalProfileFields value={form} minor={minor} onChange={(field, value) => setForm((prev) => ({ ...prev, [field]: value }))} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? "Guardando..." : "Guardar antecedentes"}
        </Button>
        {status && (
          <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? "form-error m-0" : "m-0 text-sm text-muted"}>
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
