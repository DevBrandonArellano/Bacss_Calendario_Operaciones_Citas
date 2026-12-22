import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/api/client";
import { OrderDetailPage } from "@/features/store/OrderDetailPage";
import { OrderListPage } from "@/features/store/OrderListPage";
import { ProductFormPage } from "@/features/store/ProductFormPage";
import { ProductListPage } from "@/features/store/ProductListPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {},
}));

const navigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

const WRITE = ["store:read", "store:write", "customers:read"];
const PRODUCT = { id: "p1", sku: "CAM-001", name: "Camiseta", description: "", category: "Ropa", price: "20.00", cost: "8.00", stock: 2, min_stock: 5, status: "active" };
const VARIANT = { id: "v1", product: "p1", product_name: "Camiseta", product_price: "20.00", sku: "CAM-001-M", attributes: { talla: "M" }, stock: 10, price_override: null };
const ORDER = {
  id: "o1",
  customer: "c1",
  customer_name: "Ana Torres",
  branch: "b1",
  branch_name: "Sede Principal",
  status: "pending",
  total: "40.00",
  ordered_at: "2026-12-10T10:00:00Z",
  items: [{ id: "i1", product_variant: "v1", product_name: "Camiseta", variant_sku: "CAM-001-M", variant_attributes: { talla: "M" }, quantity: 2, unit_price: "20.00", subtotal: "40.00" }],
};

function page(results: unknown[]) {
  return { data: { count: results.length, next: null, previous: null, results } };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(apiClient.get).mockImplementation((url: string) => {
    if (url === "/modules/store/products/") return Promise.resolve(page([PRODUCT]));
    if (url === "/modules/store/products/p1/") return Promise.resolve({ data: PRODUCT });
    if (url === "/modules/store/product-variants/") return Promise.resolve(page([VARIANT]));
    if (url === "/modules/store/orders/") return Promise.resolve(page([ORDER]));
    if (url === "/modules/store/orders/o1/") return Promise.resolve({ data: ORDER });
    if (url === "/branches/") return Promise.resolve(page([{ id: "b1", name: "Sede Principal" }]));
    if (url === "/customers/search/") return Promise.resolve(page([{ id: "c1", full_name: "Ana Torres", document_number: "", phone: "" }]));
    return Promise.reject(new Error(url));
  });
});

describe("ProductListPage", () => {
  it("muestra precio con moneda, stock bajo y acción de editar", async () => {
    renderWithApp(<ProductListPage />, { permissions: WRITE });

    const row = (await screen.findByText("Camiseta")).closest("tr") as HTMLElement;
    expect(within(row).getByText(/20[.,]00/)).toBeInTheDocument();
    expect(within(row).getByText("Stock bajo")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Editar Camiseta" })).toBeInTheDocument();
  });

  it("solo lectura: sin crear ni editar", async () => {
    renderWithApp(<ProductListPage />, { permissions: ["store:read"] });

    await screen.findByText("Camiseta");
    expect(screen.queryByRole("link", { name: /Nuevo producto|Editar/ })).not.toBeInTheDocument();
  });
});

describe("ProductFormPage", () => {
  it("valida antes de crear y abre la edición para agregar variantes", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...PRODUCT, id: "p9" } });
    renderWithApp(<ProductFormPage mode="create" />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Crear producto" }));
    expect(await screen.findByText("Escribe el SKU.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("SKU"), { target: { value: " cam-002 " } });
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Gorra" } });
    fireEvent.change(screen.getByLabelText("Precio de venta"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear producto" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/store/products/", expect.objectContaining({ sku: "CAM-002", name: "Gorra", price: "12", cost: "0" }))
    );
    expect(navigate).toHaveBeenCalledWith("/tienda/productos/p9/editar");
  });

  it("al editar lista variantes con atributos legibles y agrega una nueva", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: VARIANT });
    renderWithApp(<ProductFormPage mode="edit" />, { permissions: WRITE, route: "/tienda/productos/p1/editar", path: "/tienda/productos/:id/editar" });

    expect(await screen.findByText("talla: M")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("SKU de la variante"), { target: { value: "cam-001-l" } });
    fireEvent.change(screen.getByLabelText("Atributos"), { target: { value: "talla=L" } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar variante" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/store/product-variants/", {
        product: "p1",
        sku: "CAM-001-L",
        attributes: { talla: "L" },
        stock: 0,
        price_override: null,
      })
    );
  });
});

describe("OrderListPage", () => {
  it("lista pedidos con cliente, sucursal, productos y total", async () => {
    renderWithApp(<OrderListPage />, { permissions: WRITE });

    const row = (await screen.findByText("Ana Torres")).closest("tr") as HTMLElement;
    expect(within(row).getByText("Sede Principal")).toBeInTheDocument();
    expect(within(row).getByText(/40[.,]00/)).toBeInTheDocument();
    expect(within(row).getByText("Pendiente")).toBeInTheDocument();
  });

  it("crea un pedido buscando cliente y producto; la única sucursal se elige sola", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...ORDER, id: "o9" } });
    renderWithApp(<OrderListPage />, { permissions: WRITE });

    fireEvent.change(await screen.findByLabelText("Cliente"), { target: { value: "Ana" } });
    fireEvent.click(await screen.findByRole("button", { name: /Ana Torres/ }, { timeout: 2000 }));
    fireEvent.change(screen.getByLabelText("Producto 1"), { target: { value: "cami" } });
    fireEvent.click(await screen.findByRole("button", { name: /Camiseta \(talla: M\)/ }, { timeout: 2000 }));
    fireEvent.change(screen.getByLabelText("Cantidad 1"), { target: { value: "3" } });
    await waitFor(() => expect(screen.getByLabelText("Sucursal")).toHaveValue("b1"));
    fireEvent.click(screen.getByRole("button", { name: "Crear pedido" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/modules/store/orders/", {
        customer_id: "c1",
        branch_id: "b1",
        items: [{ product_variant_id: "v1", quantity: 3 }],
      })
    );
    expect(navigate).toHaveBeenCalledWith("/tienda/pedidos/o9");
  });

  it("no crea sin cliente ni producto", async () => {
    renderWithApp(<OrderListPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Crear pedido" }));

    expect(await screen.findByText("Elige el cliente.")).toBeInTheDocument();
    expect(screen.getByText("Elige el producto de cada línea.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});

describe("OrderDetailPage (nombres y cancelación)", () => {
  it("muestra productos por nombre, no por UUID, y el total", async () => {
    renderWithApp(<OrderDetailPage />, { permissions: WRITE, route: "/tienda/pedidos/o1", path: "/tienda/pedidos/:id" });

    expect(await screen.findByRole("heading", { name: "Pedido de Ana Torres" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Camiseta")).toBeInTheDocument();
    expect(within(table).queryByText("v1")).not.toBeInTheDocument();
    expect(within(table).getAllByText(/40[.,]00/)).toHaveLength(2);
  });

  it("cancelar pide confirmación", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...ORDER, status: "cancelled" } });
    renderWithApp(<OrderDetailPage />, { permissions: WRITE, route: "/tienda/pedidos/o1", path: "/tienda/pedidos/:id" });

    fireEvent.click(await screen.findByRole("button", { name: "Pasar a: Cancelado" }));
    expect(apiClient.post).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancelar pedido" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/modules/store/orders/o1/transition/", { status: "cancelled" }));
  });

  it("solo lectura: no ofrece cambiar el estado", async () => {
    renderWithApp(<OrderDetailPage />, { permissions: ["store:read"], route: "/tienda/pedidos/o1", path: "/tienda/pedidos/:id" });

    expect(await screen.findByText(/No tienes permiso para cambiarlo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pasar a/ })).not.toBeInTheDocument();
  });
});
