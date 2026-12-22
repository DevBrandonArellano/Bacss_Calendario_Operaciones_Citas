export type ClinicalSex = "female" | "male" | "other";
export type ArchiveStatus = "active" | "passive";

export const CLINICAL_SEX_LABELS: Record<ClinicalSex, string> = {
  female: "Femenino",
  male: "Masculino",
  other: "Otro",
};

export const ARCHIVE_STATUS_LABELS: Record<ArchiveStatus, string> = {
  active: "Activo",
  passive: "Archivo pasivo",
};

/** Perfil clínico compartido (backend `apps/clinical`). Dato sensible. */
export interface ClinicalProfile {
  sex: ClinicalSex | "";
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  legal_representative_name: string;
  legal_representative_document: string;
  legal_representative_relationship: string;
  allergies: string;
  current_medication: string;
  personal_history: string;
  family_history: string;
}

/** Fila del listado: solo datos administrativos, nada clínico. */
export interface DentalRecordSummary {
  id: string;
  customer: string;
  customer_name: string;
  document_number: string;
  birth_date: string | null;
  clinical_record_number: string;
  opened_at: string;
  opened_branch: string | null;
  opened_branch_name: string | null;
  last_visit_at: string | null;
  archive_status: ArchiveStatus;
}

export interface DentalRecord extends DentalRecordSummary {
  profile: ClinicalProfile;
}

export const EMPTY_CLINICAL_PROFILE: ClinicalProfile = {
  sex: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  emergency_contact_relationship: "",
  legal_representative_name: "",
  legal_representative_document: "",
  legal_representative_relationship: "",
  allergies: "",
  current_medication: "",
  personal_history: "",
  family_history: "",
};
