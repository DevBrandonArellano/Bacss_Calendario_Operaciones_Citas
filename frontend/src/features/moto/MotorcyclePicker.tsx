import { useCallback } from "react";

import { SearchPicker, type PickedOption } from "@/components/ui/SearchPicker";
import { listMotorcycles } from "@/features/moto/api";

interface MotorcyclePickerProps {
  value: PickedOption | null;
  onChange: (motorcycle: PickedOption | null) => void;
  error?: string | null;
}

/** Busca motos por placa, marca, modelo o dueño (antes un <select> con solo las 20 primeras). */
export function MotorcyclePicker({ value, onChange, error }: MotorcyclePickerProps) {
  const search = useCallback(async (q: string) => {
    const data = await listMotorcycles({ page: 1, search: q });
    return data.results.map((motorcycle) => ({
      id: motorcycle.id,
      label: `${motorcycle.plate} · ${motorcycle.brand} ${motorcycle.model}`,
      detail: motorcycle.customer_name,
    }));
  }, []);

  return (
    <SearchPicker
      label="Moto"
      noun="motos"
      placeholder="Buscar por placa, marca, modelo o dueño"
      value={value}
      onChange={onChange}
      search={search}
      error={error}
      footer={
        <p className="m-0 text-sm text-muted">
          ¿No está registrada?{" "}
          <a href="/motos/nueva" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            Regístrala en otra pestaña
          </a>{" "}
          y vuelve a buscarla.
        </p>
      }
    />
  );
}
