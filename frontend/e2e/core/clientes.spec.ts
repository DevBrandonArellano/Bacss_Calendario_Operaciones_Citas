import { expect, test } from "@playwright/test";

import { confirmDialog, expectPage, randomDocument, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("motorsAdmin") });

test.describe("Clientes", () => {
  test("no deja crear un cliente sin nombre ni apellido", async ({ page }) => {
    await page.goto("/clientes/nuevo");

    await page.getByRole("button", { name: "Crear cliente" }).click();

    await expect(page).toHaveURL(/\/clientes\/nuevo$/);
    await expect(page.getByLabel("Nombre")).toHaveAttribute("aria-invalid", "true");
  });

  test("ciclo completo: crear, buscar, editar, ver historial con documento y eliminar", async ({ page }) => {
    const lastName = `Prueba ${uniqueSuffix()}`;
    const fullName = `Rocío ${lastName}`;
    const document = randomDocument();

    await page.goto("/clientes");
    await page.getByRole("link", { name: "Nuevo cliente" }).click();
    await page.getByLabel("Nombre").fill("Rocío");
    await page.getByLabel("Apellido").fill(lastName);
    await page.getByLabel("Número de documento").fill(document);
    await page.getByLabel("Teléfono").fill("0991234567");
    await page.getByLabel("Email").fill(`rocio.${document}@ejemplo.test`);
    await page.getByRole("button", { name: "Crear cliente" }).click();
    // Al crear, la app abre la ficha (historial) del cliente nuevo.
    await expectPage(page, fullName);
    await page.getByRole("link", { name: "Volver a clientes" }).click();

    // Búsqueda por nombre y apellido juntos (regresión del defecto corregido el 2026-12-21).
    await page.getByLabel("Buscar").fill(fullName);
    const row = page.getByRole("row", { name: new RegExp(fullName) });
    await expect(row).toContainText(document);

    await row.getByRole("link", { name: `Editar ${fullName}` }).click();
    await page.getByLabel("Teléfono").fill("0987654321");
    await page.getByRole("button", { name: /Guardar/ }).click();
    await expect(page).toHaveURL(/\/clientes$/);
    await page.getByLabel("Buscar").fill(document);
    await expect(page.getByRole("row", { name: new RegExp(fullName) })).toContainText("0987654321");

    await page.getByRole("link", { name: `Historial de ${fullName}` }).click();
    await expectPage(page, fullName);
    await page.getByLabel("Archivo").setInputFiles({ name: "contrato.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 ficticio") });
    await page.getByRole("button", { name: "Subir documento" }).click();
    await expect(page.getByRole("button", { name: "Descargar contrato.pdf" })).toBeVisible();

    await page.getByRole("link", { name: "Volver a clientes" }).click();
    await page.getByLabel("Buscar").fill(document);
    await page.getByRole("button", { name: `Eliminar ${fullName}` }).click();
    await confirmDialog(page, /Eliminar/, "Eliminar");
    await expect(page.getByText("Ningún cliente coincide", { exact: false })).toBeVisible();
  });

  test("filtra por estado y cambia el orden", async ({ page }) => {
    await page.goto("/clientes");

    await page.getByLabel("Estado").selectOption({ label: "Activos" });
    await expect(page.getByRole("cell", { name: "Inactivo", exact: true })).toHaveCount(0);
    await expect(page.getByRole("cell", { name: "Activo", exact: true }).first()).toBeVisible();

    await page.getByLabel("Estado").selectOption({ label: "Inactivos" });
    await expect(page.getByRole("cell", { name: "Activo", exact: true })).toHaveCount(0);

    await page.getByLabel("Estado").selectOption({ label: "Todos" });
    await page.getByLabel("Ordenar por").selectOption({ label: "Más recientes primero" });
    await expect(page.getByRole("table", { name: "Clientes" })).toBeVisible();
  });
});
