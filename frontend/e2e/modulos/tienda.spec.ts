import { expect, test, type Page } from "@playwright/test";

import { confirmDialog, expectPage, pickCustomer, storageStateFor, uniqueSuffix } from "../support";

test.use({ storageState: storageStateFor("storeAdmin") });

/** Crea un producto con una variante con stock; devuelve el nombre y el SKU de la variante. */
async function createProductWithStock(page: Page, stock = 10) {
  const suffix = uniqueSuffix().toUpperCase();
  const name = `Sudadera ${suffix}`;
  const sku = `SUD-${suffix}`;
  await page.goto("/tienda/productos/nuevo");
  await page.getByLabel("SKU", { exact: true }).fill(sku);
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Categoría").fill("Ropa");
  await page.getByLabel("Precio de venta").fill("35");
  await page.getByLabel("Costo").fill("20");
  await page.getByLabel("Stock mínimo").fill("2");
  await page.getByRole("button", { name: "Crear producto" }).click();
  // Al crear, la app abre la edición del producto para agregarle variantes.
  await expectPage(page, "Editar producto");
  const variant = page.getByRole("form", { name: "Agregar variante" });
  await variant.getByLabel("SKU de la variante").fill(`${sku}-L`);
  await variant.getByLabel("Atributos").fill("talla=L");
  await variant.getByLabel("Stock inicial").fill(String(stock));
  await variant.getByRole("button", { name: "Agregar variante" }).click();
  await expect(page.getByText(`${sku}-L`)).toBeVisible();
  return { name, sku };
}

test.describe("Tienda", () => {
  test("un SKU repetido se rechaza con un mensaje claro (no un error del servidor)", async ({ page }) => {
    await page.goto("/tienda/productos/nuevo");
    await page.getByLabel("SKU", { exact: true }).fill("CAM-001");
    await page.getByLabel("Nombre").fill("Camiseta duplicada");
    await page.getByLabel("Precio de venta").fill("10");

    await page.getByRole("button", { name: "Crear producto" }).click();

    await expect(page.getByRole("alert").first()).toContainText(/SKU|ya existe|duplic/i);
    await expect(page).toHaveURL(/\/tienda\/productos\/nuevo$/);
  });

  test("pedido completo: producto con variante, pedido, estados hasta la entrega", async ({ page }) => {
    const { name } = await createProductWithStock(page);

    await page.goto("/tienda/pedidos");
    const form = page.getByRole("form", { name: "Nuevo pedido" });
    await pickCustomer(page, "Valeria Cordero");
    await form.getByRole("searchbox", { name: "Producto 1" }).fill(name);
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await form.getByRole("spinbutton", { name: "Cantidad 1" }).fill("2");
    await form.getByRole("button", { name: "Crear pedido" }).click();

    await expectPage(page, "Pedido de Valeria Cordero");
    await expect(page.getByRole("table", { name: "Productos del pedido de Valeria Cordero" })).toContainText("$70,00");
    // Un pedido nuevo empieza pendiente y avanza paso a paso; no se puede saltar estados.
    await expect(page.getByRole("main").getByText("Pendiente", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Pasar a: Entregado" })).toHaveCount(0);
    for (const status of ["Confirmado", "Pagado", "En preparación", "Listo", "Entregado"]) {
      await page.getByRole("button", { name: `Pasar a: ${status}` }).click();
      await expect(page.getByRole("main").getByText(status, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^Pasar a:/ })).toHaveCount(0);
  });

  test("cancelar un pedido pide confirmación", async ({ page }) => {
    const { name } = await createProductWithStock(page);
    await page.goto("/tienda/pedidos");
    const form = page.getByRole("form", { name: "Nuevo pedido" });
    await pickCustomer(page, "Valeria Cordero");
    await form.getByRole("searchbox", { name: "Producto 1" }).fill(name);
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await form.getByRole("button", { name: "Crear pedido" }).click();
    await expectPage(page, "Pedido de Valeria Cordero");

    await page.getByRole("button", { name: "Pasar a: Cancelado" }).click();
    await confirmDialog(page, "Cancelar pedido", "Cancelar pedido");

    await expect(page.getByRole("main").getByText("Cancelado", { exact: true }).first()).toBeVisible();
  });
});
