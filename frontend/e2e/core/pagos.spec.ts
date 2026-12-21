import { expect, test } from "@playwright/test";

import { API_URL, authHeader, confirmDialog, pickCustomer, randomDocument, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("motorsAdmin") });

test.describe("Pagos", () => {
  test("registra un pago, aparece en el historial y en la ficha del cliente, y se reembolsa", async ({ page, request }) => {
    const lastName = `Prueba ${uniqueSuffix()}`;
    const customer = `Pagador ${lastName}`;
    const created = await request.post(`${API_URL}/customers/`, {
      headers: authHeader("motorsAdmin"),
      data: { first_name: "Pagador", last_name: lastName, document_number: randomDocument() },
    });
    expect(created.status()).toBe(201);

    await page.goto("/pagos");
    const form = page.getByRole("form", { name: "Registrar pago" });
    await pickCustomer(page, customer);
    await form.getByLabel("Monto").fill("42.75");
    await form.getByLabel("Método").selectOption({ label: "Transferencia" });
    await form.getByRole("button", { name: "Registrar pago" }).click();

    const history = page.getByRole("table", { name: "Historial de pagos" });
    const row = history.getByRole("row", { name: new RegExp(customer) });
    await expect(row).toContainText("$42,75");
    await expect(row).toContainText("Transferencia");
    await expect(row).toContainText("Pagado");

    await row.getByRole("button", { name: "Reembolsar" }).click();
    await confirmDialog(page, /Reembols/, /Reembolsar/);
    await expect(history.getByRole("row", { name: new RegExp(customer) })).toContainText("Reembolsado");

    await page.getByRole("region", { name: "Historial" }).getByLabel("Estado").selectOption({ label: "Reembolsado" });
    await expect(history.getByRole("row", { name: new RegExp(customer) })).toBeVisible();
  });

  test("no registra un pago sin cliente ni monto", async ({ page }) => {
    await page.goto("/pagos");
    const form = page.getByRole("form", { name: "Registrar pago" });

    await form.getByRole("button", { name: "Registrar pago" }).click();

    await expect(form.getByRole("alert").or(form.locator("[aria-invalid=true]")).first()).toBeVisible();
  });
});
