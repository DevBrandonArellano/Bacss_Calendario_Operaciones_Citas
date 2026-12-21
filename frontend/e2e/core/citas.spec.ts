import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { API_URL, authHeader, expectPage, futureWeekday, pickCustomer, randomDocument, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("motorsAdmin") });

const SERVICE = "Cambio de aceite (30 min)";
const SLOT = /^\d{2}:\d{2}$/;

async function createCustomer(request: APIRequestContext, firstName: string) {
  const lastName = `Prueba ${uniqueSuffix()}`;
  const response = await request.post(`${API_URL}/customers/`, {
    headers: authHeader("motorsAdmin"),
    data: { first_name: firstName, last_name: lastName, document_number: randomDocument() },
  });
  expect(response.status()).toBe(201);
  return `${firstName} ${lastName}`;
}

/** Llena Nueva cita hasta dejar elegido un horario; devuelve la hora elegida. */
async function fillBooking(page: Page, customer: string, date: string, slotIndex = 0) {
  await page.goto("/citas/nueva");
  await pickCustomer(page, customer);
  await page.getByLabel("Servicio").selectOption({ label: SERVICE });
  await page.getByLabel("Fecha").fill(date);
  const slot = page.getByRole("button", { name: SLOT }).nth(slotIndex);
  await expect(slot).toBeVisible();
  const time = (await slot.textContent())?.trim() ?? "";
  await slot.click();
  return time;
}

test.describe("Agenda y citas", () => {
  test("Nueva cita no se guarda sin los datos obligatorios", async ({ page }) => {
    await page.goto("/citas/nueva");

    await page.getByRole("button", { name: "Guardar cita" }).click();

    await expect(page).toHaveURL(/\/citas\/nueva/);
    await expect(page.getByText("Selecciona un cliente de la lista.")).toBeVisible();
    await expect(page.getByText("Selecciona un servicio.")).toBeVisible();
    await expect(page.getByText("Elige un horario disponible.").first()).toBeVisible();
  });

  test("ciclo de vida: agenda, notas, reprogramación y cancelación", async ({ page, request }) => {
    const customer = await createCustomer(request, "Agenda");
    const date = futureWeekday();
    const time = await fillBooking(page, customer, date);
    await expect(page.getByRole("complementary", { name: "Resumen" })).toContainText(customer);
    await page.getByLabel("Notas internas (opcional)").fill("Trae su propio aceite");
    await page.getByRole("button", { name: "Guardar cita" }).click();

    // Al guardar, la agenda abre el día elegido con el panel de la cita nueva.
    await expect(page).toHaveURL(new RegExp(`/citas\\?.*date=${date}.*appointment=`));
    await expect(page.getByRole("button", { name: new RegExp(`${time}.*${customer}`) })).toBeVisible();
    const panel = page.getByRole("dialog", { name: "Detalle de la cita" });
    await expect(panel).toContainText(customer);
    await expect(panel.getByLabel("Notas internas de la cita")).toHaveValue("Trae su propio aceite");

    // Editar notas.
    await panel.getByLabel("Notas internas de la cita").fill("Trae su propio aceite. Pide factura.");
    await panel.getByRole("button", { name: "Guardar notas" }).click();
    await expect(panel.getByRole("button", { name: "Guardar notas" })).toBeDisabled();

    // Reprogramar al primer horario libre de otro día.
    const newDate = futureWeekday(25, 10);
    await panel.getByRole("button", { name: "Reprogramar" }).click();
    const reschedule = page.getByRole("dialog", { name: "Reprogramar cita" });
    await reschedule.getByLabel("Nueva fecha").fill(newDate);
    await reschedule.getByRole("button", { name: SLOT }).first().click();
    await reschedule.getByRole("button", { name: "Confirmar reprogramación" }).click();
    await expect(reschedule).toBeHidden();

    await page.goto(`/citas?view=day&date=${newDate}`);
    const moved = page.getByRole("button", { name: new RegExp(customer) });
    await expect(moved).toBeVisible();

    // Cancelar con motivo y confirmación.
    await moved.click();
    await page.getByRole("dialog", { name: "Detalle de la cita" }).getByRole("button", { name: "Cancelar cita" }).click();
    const cancel = page.getByRole("dialog", { name: "Cancelar cita" });
    await cancel.getByLabel("Motivo (opcional)").fill("El cliente viajó");
    await cancel.getByRole("button", { name: "Cancelar cita" }).click();
    await expect(cancel).toBeHidden();
    await expect(page.getByRole("button", { name: new RegExp(`${customer}.*Cancelada`) })).toBeVisible();
  });

  test("una cita se inicia y se completa desde el panel", async ({ page, request }) => {
    const customer = await createCustomer(request, "Atendido");
    const date = futureWeekday();
    await fillBooking(page, customer, date);
    await page.getByRole("button", { name: "Guardar cita" }).click();

    const panel = page.getByRole("dialog", { name: "Detalle de la cita" });
    await panel.getByRole("button", { name: "Iniciar" }).click();
    await expect(panel).toContainText("En proceso");
    await panel.getByRole("button", { name: "Marcar como completada" }).click();

    await expect(panel).toContainText("Completada");
  });

  test("dos personas eligen el mismo horario: la segunda recibe un aviso y no se duplica", async ({ page, browser, request }) => {
    const first = await createCustomer(request, "Primera");
    const second = await createCustomer(request, "Segunda");
    const date = futureWeekday();
    const otherReceptionist = await browser.newPage({ storageState: storageStateFor("motorsAdmin") });

    const time = await fillBooking(page, first, date);
    await fillBooking(otherReceptionist, second, date);
    // La segunda pestaña ya mostró ese mismo horario como libre: lo elige igual que la primera.
    await otherReceptionist.getByRole("button", { name: time, exact: true }).first().click();

    await page.getByRole("button", { name: "Guardar cita" }).click();
    await expect(page).not.toHaveURL(/\/citas\/nueva/);
    await otherReceptionist.getByRole("button", { name: "Guardar cita" }).click();

    await expect(otherReceptionist.getByRole("alert").first()).toBeVisible();
    await expect(otherReceptionist).toHaveURL(/\/citas\/nueva/);
    await otherReceptionist.close();
  });

  test("vistas del calendario y navegación entre períodos", async ({ page }) => {
    await page.goto("/citas");
    await expectPage(page, "Agenda");
    const views = page.getByRole("group", { name: "Vista del calendario" });

    for (const view of ["Día", "Mes", "Por profesional", "Lista", "Semana"]) {
      await views.getByRole("button", { name: view }).click();
      await expect(views.getByRole("button", { name: view })).toHaveAttribute("aria-pressed", "true");
    }

    const period = page.getByRole("main").getByText(/\d{1,2} – \d{1,2} \w+ \d{4}|\d{1,2} \w+ – \d{1,2} \w+/).first();
    const before = await period.textContent();
    await page.getByRole("button", { name: "Período siguiente" }).click();
    await expect(period).not.toHaveText(before ?? "");
    await page.getByRole("button", { name: "Hoy" }).click();
    await expect(period).toHaveText(before ?? "");
  });
});
