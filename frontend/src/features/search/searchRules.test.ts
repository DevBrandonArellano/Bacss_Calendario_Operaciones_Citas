import { describe, expect, it } from "vitest";

import { searchResultDetail } from "@/features/search/searchRules";
import { searchResultPath, type SearchResult } from "@/types/search";

const result = (type: SearchResult["type"], extra: Partial<SearchResult> = {}): SearchResult => ({ type, id: "x1", label: "L", detail: "", ...extra });

describe("searchResultPath", () => {
  it.each([
    [result("customer"), "/clientes/x1/historial"],
    [result("appointment", { date: "2026-12-21" }), "/citas?view=day&date=2026-12-21&appointment=x1"],
    [result("appointment"), null],
    [result("motorcycle"), "/motos/x1/historial"],
    [result("legal_case"), "/legal/casos/x1"],
    [result("order"), "/tienda/pedidos/x1"],
    [result("document"), null],
  ])("%o → %s", (input, expected) => {
    expect(searchResultPath(input)).toBe(expected);
  });
});

describe("searchResultDetail", () => {
  it("traduce el estado de citas y pedidos y deja el resto igual", () => {
    expect(searchResultDetail(result("appointment", { detail: "confirmed" }))).toBe("Confirmada");
    expect(searchResultDetail(result("legal_case", { detail: "new" }))).not.toBe("new");
    expect(searchResultDetail(result("customer", { detail: "0991234567" }))).toBe("0991234567");
  });
});
