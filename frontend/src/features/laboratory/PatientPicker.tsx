import { useCallback } from "react";

import { SearchPicker, type PickedOption } from "@/components/ui/SearchPicker";
import { listPatients } from "@/features/laboratory/api";

interface PatientPickerProps {
  value: PickedOption | null;
  onChange: (patient: PickedOption | null) => void;
  error?: string | null;
}

/** Busca pacientes por nombre o documento en el servidor. */
export function PatientPicker({ value, onChange, error }: PatientPickerProps) {
  const search = useCallback(async (q: string) => {
    const data = await listPatients({ page: 1, search: q });
    return data.results.map((patient) => ({
      id: patient.id,
      label: `${patient.first_name} ${patient.last_name}`,
      detail: patient.document_number || "Sin documento",
    }));
  }, []);

  return (
    <SearchPicker
      label="Paciente"
      noun="pacientes"
      placeholder="Buscar por nombre o documento"
      value={value}
      onChange={onChange}
      search={search}
      error={error}
      footer={
        <p className="m-0 text-sm text-muted">
          ¿Paciente nuevo?{" "}
          <a href="/laboratorio/pacientes/nuevo" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            Regístralo en otra pestaña
          </a>{" "}
          y vuelve a buscarlo.
        </p>
      }
    />
  );
}
