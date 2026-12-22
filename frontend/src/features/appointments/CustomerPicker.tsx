import { UserPlus } from "lucide-react";
import { useCallback } from "react";

import { SearchPicker, type PickedOption } from "@/components/ui/SearchPicker";
import { listCustomers } from "@/features/customers/api";

export type PickedCustomer = PickedOption;

interface CustomerPickerProps {
  value: PickedCustomer | null;
  error?: string | null;
  canRegister: boolean;
  onChange: (customer: PickedCustomer | null) => void;
  /** En Nueva cita el título de la sección ya dice «Cliente». */
  hideLabel?: boolean;
}

/** Busca clientes por nombre, documento o teléfono en el servidor (ver `SearchPicker`). */
export function CustomerPicker({ value, error, canRegister, onChange, hideLabel }: CustomerPickerProps) {
  const search = useCallback(async (q: string) => {
    const data = await listCustomers({ page: 1, q });
    return data.results.map((customer) => ({
      id: customer.id,
      label: customer.full_name,
      detail: [customer.document_number || "Sin documento", customer.phone].filter(Boolean).join(" · "),
    }));
  }, []);

  return (
    <SearchPicker
      label="Cliente"
      noun="clientes"
      placeholder="Buscar por nombre, documento o teléfono"
      value={value}
      onChange={onChange}
      search={search}
      error={error}
      hideLabel={hideLabel}
      footer={
        canRegister && (
          <p className="m-0 text-sm text-muted">
            <UserPlus className="mr-1 inline size-4" aria-hidden="true" />
            ¿Cliente nuevo?{" "}
            <a href="/clientes/nuevo" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Regístralo en otra pestaña
            </a>{" "}
            y vuelve a buscarlo aquí.
          </p>
        )
      }
    />
  );
}
