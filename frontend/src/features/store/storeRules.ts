import type { StatusTone } from "@/components/ui/StatusBadge";
import type { OrderItemSpec, OrderStatus, ProductInput, ProductStatus } from "@/types/store";

export const ORDER_STATUS_TONE: Record<OrderStatus, StatusTone> = {
  pending: "warning",
  confirmed: "info",
  paid: "success",
  preparing: "info",
  ready: "success",
  delivered: "neutral",
  cancelled: "danger",
};

export const PRODUCT_STATUS_TONE: Record<ProductStatus, StatusTone> = {
  active: "success",
  inactive: "neutral",
  discontinued: "danger",
};

/** Stock bajo: en o por debajo del mínimo configurado (si hay mínimo). */
export function isLowStock(stock: number, minStock: number): boolean {
  return minStock > 0 && stock <= minStock;
}

export type ProductErrors = Partial<Record<"sku" | "name" | "price" | "cost" | "min_stock", string>>;

export function validateProduct(form: Pick<ProductInput, "sku" | "name" | "price" | "cost" | "min_stock">): ProductErrors {
  const errors: ProductErrors = {};
  if (!form.sku.trim()) errors.sku = "Escribe el SKU.";
  if (!form.name.trim()) errors.name = "Escribe el nombre.";
  if (form.price === "" || !(Number(form.price) >= 0)) errors.price = "Escribe el precio (0 o mayor).";
  if (form.cost !== "" && !(Number(form.cost) >= 0)) errors.cost = "El costo no puede ser negativo.";
  if (!Number.isInteger(form.min_stock) || form.min_stock < 0) errors.min_stock = "El stock mínimo debe ser un entero, 0 o mayor.";
  return errors;
}

/** «talla=M, color=Rojo» → { talla: "M", color: "Rojo" }. Devuelve null si alguna parte no tiene «=». */
export function parseAttributes(text: string): Record<string, string> | null {
  const parts = text.split(",").map((part) => part.trim()).filter(Boolean);
  const entries: [string, string][] = [];
  for (const part of parts) {
    const [key, ...rest] = part.split("=");
    const value = rest.join("=").trim();
    if (!key.trim() || !value) return null;
    entries.push([key.trim(), value]);
  }
  return Object.fromEntries(entries);
}

export function formatAttributes(attributes: Record<string, string> | null | undefined): string {
  return Object.entries(attributes ?? {})
    .map(([key, value]) => `${key}: ${value}`)
    .join(" · ");
}

export interface OrderRow extends OrderItemSpec {
  /** Etiqueta para mostrar la variante elegida. */
  label: string;
}

export function validateOrderRows(rows: OrderRow[]): string | null {
  if (rows.length === 0) return "Agrega al menos un producto.";
  if (rows.some((row) => !row.product_variant_id)) return "Elige el producto de cada línea.";
  if (rows.some((row) => !Number.isInteger(row.quantity) || row.quantity < 1)) return "Cada cantidad debe ser un entero desde 1.";
  const ids = rows.map((row) => row.product_variant_id);
  if (new Set(ids).size !== ids.length) return "Un producto está repetido: suma la cantidad en una sola línea.";
  return null;
}
