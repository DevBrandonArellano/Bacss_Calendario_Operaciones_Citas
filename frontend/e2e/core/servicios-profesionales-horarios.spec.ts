import { expect, test } from "@playwright/test";

import { confirmDialog, expectPage, futureWeekday, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("motorsAdmin") });

test.describe("Servicios", () => {
  test("crea un servicio, lo edita y lo desactiva sin perderlo", async ({ page }) => {
    const name = `Lavado ${uniqueSuffix()}`;
    await page.goto("/servicios");
    await page.getByRole("link", { name: "Nuevo servicio" }).click();

    await page.getByLabel("Nombre").fill(name);
    await page.getByLabel("Categoría").fill("Estética");
    await page.getByLabel("Duración (minutos)").fill("45");
    await page.getByLabel("Precio").fill("12.50");
    await page.getByRole("button", { name: "Crear servicio" }).click();
    await expect(page).toHaveURL(/\/servicios$/);
    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row).toContainText("45 min");
    await expect(row).toContainText("$12,50");

    await row.getByRole("link", { name: `Editar ${name}` }).click();
    await page.getByLabel("Precio").fill("15");
    await page.getByLabel("Estado").selectOption({ label: "Inactivo" });
    await page.getByRole("button", { name: /Guardar/ }).click();

    await page.getByLabel("Estado").selectOption({ label: "Inactivos" });
    await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("$15,00");
    await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("Inactivo");
  });

  test("valida la duración antes de guardar", async ({ page }) => {
    await page.goto("/servicios/nuevo");
    await page.getByLabel("Nombre").fill("Servicio sin duración");
    await page.getByLabel("Duración (minutos)").fill("0");

    await page.getByRole("button", { name: "Crear servicio" }).click();

    await expect(page).toHaveURL(/\/servicios\/nuevo$/);
    await expect(page.getByLabel("Duración (minutos)")).toHaveAttribute("aria-invalid", "true");
  });
});

test.describe("Profesionales y horarios", () => {
  test("alta de un profesional, horario semanal propio y bloqueo de un día", async ({ page }) => {
    const lastName = `Prueba ${uniqueSuffix()}`;
    const fullName = `Iván ${lastName}`;
    await page.goto("/profesionales");
    await page.getByRole("link", { name: "Nuevo profesional" }).click();
    await page.getByLabel("Nombre").fill("Iván");
    await page.getByLabel("Apellido").fill(lastName);
    await page.getByLabel("Especialidad").fill("Electricidad");
    await page.getByLabel("Sucursal").selectOption({ label: "Sucursal Norte" });
    await page.getByRole("checkbox", { name: /Cambio de aceite/ }).check();
    await page.getByRole("button", { name: "Crear profesional" }).click();
    await expect(page).toHaveURL(/\/profesionales$/);
    const row = page.getByRole("row", { name: new RegExp(fullName) });
    await expect(row).toContainText("1 servicio");

    // Horario semanal: un tramo laboral el lunes.
    await row.getByRole("link", { name: `Horario de ${fullName}` }).click();
    await expectPage(page, "Horarios");
    const weekly = page.getByRole("region", { name: `Horario semanal de ${fullName}` });
    await weekly.getByRole("button", { name: "Añadir tramo" }).click();
    let dialog = page.getByRole("dialog", { name: "Añadir tramo" });
    await dialog.getByLabel("Día").selectOption({ label: "Lunes" });
    await dialog.getByLabel("Desde").fill("08:00");
    await dialog.getByLabel("Hasta").fill("12:00");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(weekly.getByText("08:00 – 12:00")).toBeVisible();

    // Un tramo que se solapa con el anterior se rechaza con un mensaje claro.
    await weekly.getByRole("button", { name: "Añadir tramo" }).click();
    dialog = page.getByRole("dialog", { name: "Añadir tramo" });
    await dialog.getByLabel("Día").selectOption({ label: "Lunes" });
    await dialog.getByLabel("Desde").fill("11:00");
    await dialog.getByLabel("Hasta").fill("13:00");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();

    // Un bloqueo de ausencia para ese profesional y su eliminación con confirmación.
    const blockDate = futureWeekday(10, 30);
    await page.getByRole("button", { name: "Bloqueos y ausencias" }).click();
    await page.getByRole("button", { name: "Nuevo bloqueo" }).click();
    dialog = page.getByRole("dialog", { name: "Nuevo bloqueo" });
    await dialog.getByLabel("Aplica a").selectOption({ label: fullName });
    await dialog.getByLabel("Fecha").fill(blockDate);
    await dialog.getByLabel("Motivo").selectOption({ label: "Ausencia" });
    await dialog.getByLabel("Notas (opcional)").fill(`Capacitación ${lastName}`);
    await dialog.getByRole("button", { name: "Guardar bloqueo" }).click();
    const blocks = page.getByRole("region", { name: "Bloqueos y ausencias" });
    const block = blocks.getByRole("listitem").filter({ hasText: `Capacitación ${lastName}` });
    await expect(block).toContainText("Ausencia");

    await block.getByRole("button", { name: /Eliminar bloqueo/ }).click();
    await confirmDialog(page, "Eliminar bloqueo", "Eliminar");
    await expect(blocks.getByText(`Capacitación ${lastName}`)).toHaveCount(0);
  });

  test("un bloqueo no se puede crear en una fecha pasada", async ({ page }) => {
    await page.goto("/horarios?vista=bloqueos");
    await page.getByRole("button", { name: "Nuevo bloqueo" }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo bloqueo" });

    await dialog.getByLabel("Fecha").fill("2020-01-06");

    // Prevención de errores: el aviso aparece al escribir y no deja guardar.
    await expect(dialog.getByText("No se pueden crear bloqueos en fechas pasadas.")).toBeVisible();
    await expect(dialog.getByLabel("Fecha")).toHaveAttribute("aria-invalid", "true");
  });
});
