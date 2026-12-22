import { expect, test } from "@playwright/test";

import { confirmDialog, expectPage, pickCustomer, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("motorsAdmin") });

/** Placa única por corrida con el formato ecuatoriano de moto (AAA-0000). */
function randomPlate(): string {
  const letters = Array.from({ length: 3 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
  return `${letters}-${String(Math.floor(Math.random() * 10_000)).padStart(4, "0")}`;
}

test.describe("Taller de motos", () => {
  test("registra una moto, la busca y edita su kilometraje", async ({ page }) => {
    const plate = randomPlate();
    await page.goto("/motos");
    await page.getByRole("link", { name: "Nueva moto" }).click();
    await pickCustomer(page, "Miguel Soto");
    await page.getByLabel("Placa").fill(plate);
    await page.getByLabel("Marca").fill("Suzuki");
    await page.getByLabel("Modelo").fill("GN125");
    await page.getByLabel("Año").fill("2021");
    await page.getByLabel("Kilometraje").fill("12000");
    await page.getByRole("button", { name: "Registrar moto" }).click();

    await page.goto("/motos");
    await page.getByLabel("Buscar").fill(plate);
    const row = page.getByRole("row", { name: new RegExp(plate) });
    await expect(row).toContainText("Suzuki GN125");
    await expect(row).toContainText("Miguel Soto");

    await row.getByRole("link", { name: `Editar ${plate}` }).click();
    await page.getByLabel("Kilometraje").fill("12500");
    await page.getByRole("button", { name: /Guardar/ }).click();
    await page.goto("/motos");
    await page.getByLabel("Buscar").fill(plate);
    await expect(page.getByRole("row", { name: new RegExp(plate) })).toContainText("12.500 km");
  });

  test("orden de trabajo completa: ítems, total, estados y entrega confirmada", async ({ page }) => {
    const plate = randomPlate();
    await page.goto("/motos/nueva");
    await pickCustomer(page, "Carlos Andrade");
    await page.getByLabel("Placa").fill(plate);
    await page.getByLabel("Marca").fill("Honda");
    await page.getByLabel("Modelo").fill("XR150");
    await page.getByRole("button", { name: "Registrar moto" }).click();

    await page.goto("/ordenes-trabajo");
    const form = page.getByRole("form", { name: "Nueva orden de trabajo" });
    await form.getByLabel("Moto").fill(plate);
    await page.getByRole("button", { name: new RegExp(plate) }).click();
    await form.getByLabel("Notas de recepción (opcional)").fill("Ruido en la cadena");
    await form.getByRole("button", { name: "Crear orden de trabajo" }).click();
    await expectPage(page, `Orden de ${plate}`);

    const items = page.getByRole("form", { name: "Agregar ítem" });
    await items.getByLabel("Tipo").selectOption({ label: "Repuesto" });
    await items.getByLabel("Descripción").fill("Kit de arrastre");
    await items.getByLabel("Cantidad").fill("1");
    await items.getByLabel("Precio unitario").fill("45");
    await items.getByRole("button", { name: "Agregar ítem" }).click();
    await expect(page.getByText("Total $45,00")).toBeVisible();
    await items.getByLabel("Tipo").selectOption({ label: "Mano de obra" });
    await items.getByLabel("Descripción").fill("Instalación");
    await items.getByLabel("Cantidad").fill("2");
    await items.getByLabel("Precio unitario").fill("7.50");
    await items.getByRole("button", { name: "Agregar ítem" }).click();
    await expect(page.getByText("Total $60,00")).toBeVisible();

    // Flujo del taller: el cliente autoriza el presupuesto antes de reparar.
    for (const status of ["En diagnóstico", "Esperando autorización", "En reparación", "Terminada"]) {
      await page.getByRole("button", { name: `Pasar a: ${status}` }).click();
      await expect(page.getByRole("main").getByText(status, { exact: true }).first()).toBeVisible();
    }
    await page.getByRole("button", { name: "Pasar a: Entregada" }).click();
    await confirmDialog(page, "Entregar la moto", "Marcar como entregada");
    await expect(page.getByRole("main").getByText("Entregada", { exact: true }).first()).toBeVisible();
    // Una orden entregada ya no admite ítems.
    await expect(page.getByRole("form", { name: "Agregar ítem" })).toHaveCount(0);

    await page.getByRole("link", { name: "Historial de la moto" }).click();
    await expectPage(page, plate);
    await expect(page.getByRole("table", { name: `Órdenes de trabajo de ${plate}` })).toContainText("Entregada");
  });

  test("agrega una entrada al historial de servicios de la moto", async ({ page }) => {
    await page.goto("/motos");
    await page.getByLabel("Buscar").fill("PBB-5678");
    await page.getByRole("link", { name: "Historial de PBB-5678" }).click();
    const note = `Cambio de bujía ${uniqueSuffix()}`;
    const form = page.getByRole("form", { name: "Nueva entrada de historial" });

    await form.getByLabel("Fecha de servicio").fill("2026-12-01");
    await form.getByLabel("Kilometraje").fill("3300");
    await form.getByLabel("Costo").fill("8");
    await form.getByLabel("Descripción del servicio").fill(note);
    await form.getByRole("button", { name: "Agregar al historial" }).click();

    await expect(page.getByText(note)).toBeVisible();
  });
});
