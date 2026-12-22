import { expect, test } from "@playwright/test";

import { confirmDialog, expectPage, futureWeekday, pickCustomer, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("legalAdmin") });

test.describe("Despacho legal", () => {
  test("ciclo de un caso: alta, evento, audiencia, tarea y cierre confirmado", async ({ page }) => {
    const caseNumber = `LEG-${uniqueSuffix().toUpperCase()}`;
    await page.goto("/legal/casos");
    const form = page.getByRole("form", { name: "Nuevo caso" });
    await form.getByLabel("Número de caso").fill(caseNumber);
    await form.getByLabel("Tipo de caso").fill("Laboral");
    await pickCustomer(page, "Iván Moreno");
    await form.getByLabel("Abogado responsable").selectOption({ label: "Marco Abogado" });
    await form.getByLabel("Prioridad").selectOption({ label: "Alta" });
    await form.getByLabel("Descripción").fill("Despido intempestivo");
    await form.getByRole("button", { name: "Crear caso" }).click();
    // Al crear, la app abre el caso.
    await expectPage(page, `Caso ${caseNumber}`);
    await expect(page.getByRole("main")).toContainText("Prioridad alta");

    const event = page.getByRole("form", { name: "Agregar evento" });
    await event.getByLabel("Tipo de evento").fill("Reunión con el cliente");
    await event.getByLabel("Detalle del evento").fill("Se revisan pruebas documentales");
    await event.getByRole("button", { name: "Agregar evento" }).click();
    await expect(page.getByText("Se revisan pruebas documentales")).toBeVisible();

    const hearing = page.getByRole("form", { name: "Programar audiencia" });
    await hearing.getByLabel("Fecha y hora").fill(`${futureWeekday(5, 20)}T10:30`);
    await hearing.getByLabel("Lugar").fill("Unidad Judicial de Trabajo");
    await hearing.getByRole("button", { name: "Programar audiencia" }).click();
    await expect(page.getByText("Unidad Judicial de Trabajo")).toBeVisible();
    await page.getByRole("button", { name: /como realizada/ }).first().click();
    await expect(page.getByText("Realizada").first()).toBeVisible();

    const task = page.getByRole("form", { name: "Agregar tarea del caso" });
    await task.getByLabel("Título de la tarea").fill("Presentar escrito de pruebas");
    await task.getByLabel("Fecha límite").fill(futureWeekday(3, 5));
    await task.getByRole("button", { name: /Agregar/ }).click();
    await page.getByRole("button", { name: "Marcar completada: Presentar escrito de pruebas" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Presentar escrito de pruebas" })).toContainText("Completada");

    await page.getByRole("button", { name: "Pasar a: En revisión" }).click();
    await expect(page.getByRole("main").getByText("En revisión", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Pasar a: Cerrado" }).click();
    await confirmDialog(page, "Cerrar caso", "Cerrar caso");
    await expect(page.getByRole("main").getByText("Cerrado", { exact: true }).first()).toBeVisible();
  });

  test("no crea un caso sin número ni tipo", async ({ page }) => {
    await page.goto("/legal/casos");
    const form = page.getByRole("form", { name: "Nuevo caso" });

    await form.getByRole("button", { name: "Crear caso" }).click();

    await expect(form.getByLabel("Número de caso")).toHaveAttribute("aria-invalid", "true");
  });
});
