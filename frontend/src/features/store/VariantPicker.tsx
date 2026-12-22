import { useCallback } from "react";

import { SearchPicker, type PickedOption } from "@/components/ui/SearchPicker";
import { listProductVariants } from "@/features/store/api";
import { formatAttributes } from "@/features/store/storeRules";

interface VariantPickerProps {
  label: string;
  value: PickedOption | null;
  onChange: (variant: PickedOption | null) => void;
  error?: string | null;
}

/** Busca la variante a vender por nombre de producto o SKU. */
export function VariantPicker({ label, value, onChange, error }: VariantPickerProps) {
  const search = useCallback(async (q: string) => {
    const data = await listProductVariants({ page: 1, search: q });
    return data.results.map((variant) => {
      const attributes = formatAttributes(variant.attributes);
      return {
        id: variant.id,
        label: attributes ? `${variant.product_name} (${attributes})` : variant.product_name,
        detail: `${variant.sku} · ${variant.stock} en stock`,
      };
    });
  }, []);

  return <SearchPicker label={label} noun="productos" placeholder="Buscar por producto o SKU" value={value} onChange={onChange} search={search} error={error} />;
}
