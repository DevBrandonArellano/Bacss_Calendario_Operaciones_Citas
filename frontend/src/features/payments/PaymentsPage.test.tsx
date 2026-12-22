import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiClient } from "@/api/client";
import { PaymentsPage } from "@/features/payments/PaymentsPage";
import { renderWithApp } from "@/test-support/renderWithApp";

vi.mock("@/api/client", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  ApiError: class ApiError extends Error {
    status?: number;
    constructor(body: { message: string }, status?: number) {
      super(body.message);
      this.status = status;
    }
  },
}));

const WRITE = ["payments:read", "payments:write", "customers:read"];
const EMPTY_PAGE = { count: 0, next: null, previous: null, results: [] };

const CUSTOMER = {
  id: "cust-1",
  branch: null,
  first_name: "Ana",
  last_name: "Pérez",
  full_name: "Ana Pérez",
  document_type: "",
  document_number: "0102030405",
  phone: "0999999999",
  email: "ana@test.com",
  address: "",
  birth_date: null,
  notes: "",
  status: "active",
  registered_at: "2026-01-01T00:00:00Z",
};

const PAYMENT = {
  id: "pay-1",
  appointment: null,
  appointment_date: null,
  customer: "cust-1",
  customer_name: "Ana Pérez",
  amount: "25.00",
  method: "cash",
  status: "paid",
  paid_at: "2026-01-01T10:00:00Z",
  refunded_at: null,
  notes: "",
  created_at: "2026-01-01T10:00:00Z",
};

const APPOINTMENT = {
  id: "appt-1",
  branch: "b1",
  branch_name: "Norte",
  customer: "cust-1",
  customer_name: "Ana Pérez",
  service: "s1",
  service_name: "Corte",
  employee: "e1",
  employee_name: "Luis",
  appointment_date: "2026-12-01",
  start_time: "10:00:00",
  end_time: "10:30:00",
  duration_minutes: 30,
  status: "completed",
  notes: "",
  price: "25.00",
  payment_status: "unpaid",
  booking_channel: "staff",
};

function mockApi({ payments = [PAYMENT] }: { payments?: unknown[] } = {}) {
  vi.mocked(apiClient.get).mockImplementation((url: string, config?: AxiosRequestConfig) => {
    void config;
    if (url === "/payments/") return Promise.resolve({ data: { ...EMPTY_PAGE, count: payments.length, results: payments } });
    if (url === "/customers/search/" || url === "/customers/") return Promise.resolve({ data: { ...EMPTY_PAGE, count: 1, results: [CUSTOMER] } });
    if (url === "/customers/cust-1/") return Promise.resolve({ data: CUSTOMER });
    if (url === "/appointments/") return Promise.resolve({ data: { ...EMPTY_PAGE, count: 1, results: [APPOINTMENT] } });
    return Promise.resolve({ data: EMPTY_PAGE });
  });
}

async function chooseCustomer() {
  fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Ana" } });
  fireEvent.click(await screen.findByRole("button", { name: /Ana Pérez/ }, { timeout: 2000 }));
}

function paymentCalls() {
  return vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "/payments/").map(([, config]) => config?.params as Record<string, unknown>);
}

beforeEach(() => {
  vi.resetAllMocks();
  mockApi();
});

describe("PaymentsPage", () => {
  it("muestra los pagos con el monto en la moneda de la empresa y su estado", async () => {
    renderWithApp(<PaymentsPage />, { permissions: WRITE, currency: "USD" });

    const row = (await screen.findByText("Ana Pérez")).closest("tr") as HTMLElement;
    expect(within(row).getByText(/25[.,]00/)).toBeInTheDocument();
    expect(within(row).getByText("Efectivo")).toBeInTheDocument();
    expect(within(row).getByText("Pagado")).toBeInTheDocument();
  });

  it("muestra un mensaje cuando no hay pagos", async () => {
    mockApi({ payments: [] });
    renderWithApp(<PaymentsPage />, { permissions: WRITE });

    expect(await screen.findByText("No hay pagos registrados todavía.")).toBeInTheDocument();
  });

  it("busca un cliente, elige una de sus citas y registra el pago", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: PAYMENT });
    renderWithApp(<PaymentsPage />, { permissions: WRITE });

    await chooseCustomer();
    const appointment = await screen.findByRole("option", { name: /Corte · Completada/ });
    fireEvent.change(screen.getByLabelText("Cita relacionada (opcional)"), { target: { value: (appointment as HTMLOptionElement).value } });
    fireEvent.change(screen.getByLabelText("Monto"), { target: { value: "25.00" } });
    fireEvent.change(screen.getByLabelText("Método"), { target: { value: "card" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith("/payments/", { customer_id: "cust-1", appointment_id: "appt-1", amount: "25.00", method: "card" })
    );
    expect(await screen.findByText("Pago registrado para Ana Pérez.")).toBeInTheDocument();
    const calls = paymentCalls();
    expect(calls[calls.length - 1]).toMatchObject({ customer: "cust-1" });
  });

  it("no registra sin cliente ni con monto 0, y explica qué falta", async () => {
    renderWithApp(<PaymentsPage />, { permissions: WRITE });

    await screen.findByText("Ana Pérez");
    fireEvent.change(screen.getByLabelText("Monto"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));

    expect(await screen.findByText("Elige el cliente que paga.")).toBeInTheDocument();
    expect(screen.getByText("Ingresa un monto mayor a cero.")).toBeInTheDocument();
    expect(apiClient.post).not.toHaveBeenCalled();
  });

  it("muestra el mensaje del servidor si el pago se rechaza", async () => {
    vi.mocked(apiClient.post).mockRejectedValueOnce(new ApiError({ message: "La cita ya está pagada." } as never, 409));
    renderWithApp(<PaymentsPage />, { permissions: WRITE });

    await chooseCustomer();
    fireEvent.change(screen.getByLabelText("Monto"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pago" }));

    expect(await screen.findByText("La cita ya está pagada.")).toBeInTheDocument();
  });

  it("reembolsa solo después de confirmar, mostrando monto y cliente", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...PAYMENT, status: "refunded" } });
    renderWithApp(<PaymentsPage />, { permissions: WRITE });

    fireEvent.click(await screen.findByRole("button", { name: "Reembolsar" }));
    const dialog = await screen.findByRole("dialog", { name: "Reembolsar pago" });
    expect(dialog).toHaveTextContent("Ana Pérez");
    expect(apiClient.post).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Reembolsar" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/payments/pay-1/refund/", {}));
  });

  it("desde el historial del cliente filtra por él y «Ver todos» quita el filtro", async () => {
    renderWithApp(<PaymentsPage />, { permissions: WRITE, route: "/pagos?customer=cust-1" });

    expect(await screen.findByText("Pagos de")).toBeInTheDocument();
    expect(paymentCalls()[0]).toMatchObject({ customer: "cust-1" });
    fireEvent.click(screen.getByRole("button", { name: "Ver todos" }));

    await waitFor(() => {
      const calls = paymentCalls();
      expect(calls[calls.length - 1].customer).toBeUndefined();
    });
  });

  it("solo lectura: no registra ni reembolsa", async () => {
    renderWithApp(<PaymentsPage />, { permissions: ["payments:read"] });

    await screen.findByText("Ana Pérez");
    expect(screen.queryByRole("heading", { name: "Registrar pago" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reembolsar" })).not.toBeInTheDocument();
  });
});
