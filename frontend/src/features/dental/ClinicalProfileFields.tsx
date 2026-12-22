import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { CLINICAL_SEX_LABELS, type ClinicalProfile, type ClinicalSex } from "@/types/dental";

const SEX_OPTIONS: ClinicalSex[] = ["female", "male", "other"];

type TextKey = Exclude<keyof ClinicalProfile, "sex">;

interface ClinicalProfileFieldsProps {
  value: ClinicalProfile;
  onChange: (field: keyof ClinicalProfile, value: string) => void;
  /** Paciente menor de edad: se pide el representante legal. */
  minor?: boolean;
}

/** Campos del perfil clínico agrupados como en la historia clínica: alergias, antecedentes y contactos. */
export function ClinicalProfileFields({ value, onChange, minor = false }: ClinicalProfileFieldsProps) {
  const text = (field: TextKey, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(control) => <input {...control} autoComplete="off" value={value[field]} onChange={(e) => onChange(field, e.target.value)} />}
    </Field>
  );
  const area = (field: TextKey, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(control) => <textarea {...control} rows={3} value={value[field]} onChange={(e) => onChange(field, e.target.value)} />}
    </Field>
  );

  return (
    <>
      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Alergias y medicación</h2>
        {area("allergies", "Alergias", "Se muestran destacadas en la ficha del paciente.")}
        {area("current_medication", "Medicación actual")}
        <Field label="Sexo">
          {(control) => (
            <select {...control} value={value.sex} onChange={(e) => onChange("sex", e.target.value)}>
              <option value="">Sin especificar</option>
              {SEX_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {CLINICAL_SEX_LABELS[option]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Antecedentes</h2>
        {area("personal_history", "Antecedentes personales", "Enfermedades, cirugías y tratamientos previos relevantes.")}
        {area("family_history", "Antecedentes familiares")}
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Contacto de emergencia</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {text("emergency_contact_name", "Nombre")}
          {text("emergency_contact_phone", "Teléfono")}
          {text("emergency_contact_relationship", "Parentesco")}
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="m-0 text-lg font-semibold text-ink">Representante legal</h2>
        <p className={minor ? "m-0 text-sm font-medium text-caution" : "m-0 text-sm text-muted"}>
          {minor ? "El paciente es menor de edad: registra a su representante legal." : "Solo si el paciente es menor de edad o lo necesita."}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {text("legal_representative_name", "Nombre del representante")}
          {text("legal_representative_document", "Cédula del representante")}
          {text("legal_representative_relationship", "Parentesco del representante")}
        </div>
      </Card>
    </>
  );
}
