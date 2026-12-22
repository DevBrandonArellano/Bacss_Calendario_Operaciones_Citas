import { describe, expect, it } from "vitest";

import { formatAttributes, isLowStock, parseAttributes, validateOrderRows, validateProduct } from "@/features/store/storeRules";

describe("isLowStock", () => {
  it.each([
    [5, 5, true],
    [6, 5, false],
    [0, 0, false],
  ])("stock %s mínimo %s → %s", (stock, min, expected) => {
    expect(isLowStock(stock, min)).toBe(expected);
  });
});

describe("validateProduct", () => {
  const valid = { sku: "CAM-1", name: "Camiseta", price: "20", cost: "", min_stock: 0 };
  it("acepta un producto válido", () => expect(validateProduct(valid)).toEqual({}));
  it("detecta campos inválidos", () => {
    expect(Object.keys(validateProduct({ sku: " ", name: "", price: "-1", cost: "-2", min_stock: 1.5 })).sort()).toEqual(["cost", "min_stock", "name", "price", "sku"]);
  });
});

describe("atributos de variante", () => {
  it("interpreta y vuelve a mostrar", () => {
    const parsed = parseAttributes(" talla = M , color=Rojo ");
    expect(parsed).toEqual({ talla: "M", color: "Rojo" });
    expect(formatAttributes(parsed)).toBe("talla: M · color: Rojo");
  });
  it("vacío es válido y una parte sin «=» no", () => {
    expect(parseAttributes("")).toEqual({});
    expect(parseAttributes("talla")).toBeNull();
  });
});

describe("validateOrderRows", () => {
  const row = { product_variant_id: "v1", quantity: 1, label: "Camiseta" };
  it.each([
    [[row], null],
    [[], "Agrega al menos un producto."],
    [[{ ...row, product_variant_id: "" }], "Elige el producto de cada línea."],
    [[{ ...row, quantity: 0 }], "Cada cantidad debe ser un entero desde 1."],
    [[row, row], "Un producto está repetido: suma la cantidad en una sola línea."],
  ])("%j → %s", (rows, expected) => {
    expect(validateOrderRows(rows)).toBe(expected);
  });
});
