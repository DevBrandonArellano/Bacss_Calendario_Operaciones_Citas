import { expect, test } from "@playwright/test";

import { expectPage, mainNav, storageStateFor } from "../support";

test.describe("Administración (Motors Ecuador)", () => {
  test.use({ storageState: storageStateFor("motorsAdmin") });

  test("el Dashboard muestra indicadores financieros y cambia de período", async ({ page }) => {
    await page.goto("/dashboard");
    const indicators = page.getByRole("region", { name: "Indicadores" });
    await expect(indicators).toContainText("Ingresos cobrados");

    const period = page.getByRole("group", { name: "Período" });
    await period.getByRole("button", { name: "Últimos 30 días" }).click();
    await expect(period.getByRole("button", { name: "Últimos 30 días" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("link", { name: "Crear cita" }).first().click();
    await expectPage(page, "Nueva cita");
  });

  test("el menú muestra solo los módulos activos de la empresa", async ({ page }) => {
    await page.goto("/dashboard");
    const nav = mainNav(page);

    await expect(nav.getByRole("link", { name: "Motos" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Órdenes de trabajo" })).toBeVisible();
    for (const hidden of ["Pedidos de laboratorio", "Productos", "Casos", "Odontología"]) {
      await expect(nav.getByText(hidden)).toHaveCount(0);
    }
    await page.goto("/tienda/productos");
    await expect(page).toHaveURL(/\/citas/);
  });

  test("el tema oscuro se aplica y se recuerda al recargar", async ({ page }) => {
    await page.goto("/dashboard");

    await page.getByLabel("Tema").selectOption({ label: "Oscuro" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByLabel("Tema").selectOption({ label: "Claro" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("Reportes: rango inválido avisa; rango válido y reporte del módulo", async ({ page }) => {
    await page.goto("/reportes");
    const range = page.getByRole("form", { name: "Rango del reporte" });

    await range.getByLabel("Desde").fill("2026-12-31");
    await range.getByLabel("Hasta").fill("2026-01-01");
    await range.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByText("«Desde» no puede ser posterior a «Hasta».")).toBeVisible();

    await range.getByLabel("Desde").fill("2026-01-01");
    await range.getByLabel("Hasta").fill("2026-12-31");
    await range.getByRole("button", { name: "Aplicar" }).click();
    await expect(page.getByText("Del 01 ene 2026 al 31 dic 2026.")).toBeVisible();

    await page.getByRole("group", { name: "Módulo" }).getByRole("button", { name: "Taller de motos" }).click();
    await expect(page.getByText("Órdenes de trabajo").first()).toBeVisible();
  });

  test("Auditoría: filtra por acción y tipo, y exporta CSV", async ({ page }) => {
    await page.goto("/auditoria");
    const filters = page.getByRole("form", { name: "Filtros de auditoría" });

    await filters.getByLabel("Acción").selectOption({ label: "Creación" });
    await filters.getByLabel("Tipo de registro").selectOption({ label: "Cliente" });
    await filters.getByRole("button", { name: "Filtrar" }).click();
    const table = page.getByRole("table").first();
    await expect(table).toContainText("Creación");
    await expect(table).not.toContainText("Inicio de sesión");

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar CSV" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
  });

  test("Búsqueda global encuentra clientes y citas, y enlaza a la ficha", async ({ page }) => {
    await page.goto("/buscar");
    await page.getByLabel("Texto a buscar").fill("Carlos Andrade");
    await page.getByRole("button", { name: "Buscar" }).click();

    await expect(page.getByRole("status")).toContainText("resultado");
    await page.getByRole("region", { name: "Cliente" }).getByRole("link", { name: "Carlos Andrade" }).click();
    await expectPage(page, "Carlos Andrade");
  });

  test("Búsqueda sin resultados lo dice", async ({ page }) => {
    await page.goto("/buscar?q=zzzz-no-existe");

    await expect(page.getByText("No se encontraron resultados.")).toBeVisible();
    await expect(page.getByText("Nada coincide con «zzzz-no-existe». Prueba con otra palabra.")).toBeVisible();
  });

  test("Notificaciones: filtra entre todas y sin leer", async ({ page }) => {
    await page.goto("/notificaciones");
    const show = page.getByRole("group", { name: "Mostrar" });

    await show.getByRole("button", { name: "Sin leer" }).click();
    await expect(show.getByRole("button", { name: "Sin leer" })).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("Recepción (mínimo privilegio)", () => {
  test.use({ storageState: storageStateFor("reception") });

  test("el Dashboard no muestra cifras de ingresos", async ({ page }) => {
    await page.goto("/dashboard");

    await expect(page.getByRole("region", { name: "Indicadores" })).toBeVisible();
    await expect(page.getByText("Ingresos cobrados")).toHaveCount(0);
  });

  test("no ve Auditoría ni puede crear servicios o profesionales", async ({ page }) => {
    await page.goto("/servicios");
    await expectPage(page, "Servicios");
    await expect(page.getByRole("link", { name: "Nuevo servicio" })).toHaveCount(0);
    await expect(mainNav(page).getByRole("link", { name: "Auditoría" })).toHaveCount(0);

    await page.goto("/profesionales");
    await expect(page.getByRole("link", { name: "Nuevo profesional" })).toHaveCount(0);

    await page.goto("/auditoria");
    await expect(page.getByText("No tienes permiso para ver esta información.")).toBeVisible();
  });

  test("sí puede registrar clientes y agendar", async ({ page }) => {
    await page.goto("/clientes");
    await expect(page.getByRole("link", { name: "Nuevo cliente" })).toBeVisible();
    await page.goto("/citas");
    await expect(page.getByRole("link", { name: "Nueva cita" }).first()).toBeVisible();
  });
});
