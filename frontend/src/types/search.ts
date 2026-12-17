export type SearchResultType = "customer" | "appointment" | "motorcycle" | "legal_case" | "order" | "document";

export interface SearchResult {
  type: SearchResultType;
  id: string;
  label: string;
  /** Para citas y pedidos es el código de estado (ver `searchResultDetail`). */
  detail: string;
  /** Solo en citas: fecha ISO, para abrirla en la agenda. */
  date?: string;
}

export const SEARCH_RESULT_TYPE_LABELS: Record<SearchResultType, string> = {
  customer: "Cliente",
  appointment: "Cita",
  motorcycle: "Moto",
  legal_case: "Caso legal",
  order: "Pedido",
  document: "Documento",
};

// Ruta de detalle por tipo de resultado; los que no tienen pantalla propia se listan sin enlace.
export function searchResultPath(result: SearchResult): string | null {
  switch (result.type) {
    case "customer":
      return `/clientes/${result.id}/historial`;
    case "appointment":
      return result.date ? `/citas?view=day&date=${result.date}&appointment=${result.id}` : null;
    case "motorcycle":
      return `/motos/${result.id}/historial`;
    case "legal_case":
      return `/legal/casos/${result.id}`;
    case "order":
      return `/tienda/pedidos/${result.id}`;
    default:
      return null;
  }
}
