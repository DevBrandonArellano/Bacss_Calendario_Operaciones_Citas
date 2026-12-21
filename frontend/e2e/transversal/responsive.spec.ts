import { expect, test, type Page } from "@playwright/test";

import { readData, storageStateFor, type Role } from "../support";

/** Se corre en el proyecto «movil» (Pixel 7, pantalla táctil). */

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "la página no debe desplazarse a lo ancho").toBeLessThanOrEqual(1);
}

const SCREENS: { route: string; role: Role | null }[] = [
  { route: "/", role: null },
  { route: "/funcionalidades", role: null },
  { route: "/login", role: null },
  { route: "/dashboard", role: "motorsAdmin" },
  { route: "/citas", role: "motorsAdmin" },
  { route: "/citas/nueva", role: "motorsAdmin" },
  { route: "/clientes", role: "motorsAdmin" },
  { route: "/clientes/nuevo", role: "motorsAdmin" },
  { route: "/pagos", role: "motorsAdmin" },
  { route: "/horarios", role: "motorsAdmin" },
  { route: "/reportes", role: "motorsAdmin" },
  { route: "/ordenes-trabajo", role: "motorsAdmin" },
  { route: "/laboratorio/pedidos", role: "labAdmin" },
  { route: "/tienda/pedidos", role: "storeAdmin" },
  { route: "/legal/casos", role: "legalAdmin" },
  { route: "/odontologia/pacientes", role: "dentist" },
  { route: "/odontologia/pacientes/nuevo", role: "dentist" },
];

test.describe("En el celular", () => {
  for (const { route, role } of SCREENS) {
    test.describe(route, () => {
      if (role) test.use({ storageState: storageStateFor(role) });

      test(`${route} entra en pantalla sin desplazamiento horizontal`, async ({ page }) => {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        await page.waitForLoadState("networkidle");

        await expectNoHorizontalScroll(page);
      });
    });
  }

  test.describe("Navegación y uso táctil", () => {
    test.use({ storageState: storageStateFor("motorsAdmin") });

    test("el menú principal se abre y lleva a otra pantalla", async ({ page }) => {
      await page.goto("/dashboard");
      await page.getByRole("button", { name: "Abrir menú" }).tap();
      await expect(page.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true");

      await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Clientes" }).tap();

      await expect(page.getByRole("heading", { level: 1, name: "Clientes" })).toBeVisible();
      // Al navegar, el menú se cierra solo para no tapar la pantalla.
      await expect(page.getByRole("button", { name: "Abrir menú" })).toHaveAttribute("aria-expanded", "false");
    });
  });

  test.describe("Ficha odontológica", () => {
    test.use({ storageState: storageStateFor("dentist") });

    test("muestra alergias y pestañas, y se edita con toques", async ({ page }) => {
      await page.goto(`/odontologia/pacientes/${readData().withRecord.recordId}`);

      await expect(page.getByRole("note", { name: "Alergias" })).toBeVisible();
      await page.getByRole("tab", { name: "Antecedentes" }).tap();
      await expect(page.getByRole("button", { name: "Guardar antecedentes" })).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  });
});
