import { expect, test } from "@playwright/test";

import { DEMO_PASSWORD, storageStateFor, USERS } from "../support";

const PATIENTS_URL = "/odontologia/pacientes";

test.describe("Acceso al módulo Odontología", () => {
  test("la odontóloga inicia sesión y llega a Pacientes desde el menú", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(USERS.dentist);
    await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Ingresar" }).click();

    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByText("Odontología")).toBeVisible();
    await nav.getByRole("link", { name: "Pacientes" }).click();

    await expect(page).toHaveURL(PATIENTS_URL);
    await expect(page.getByRole("heading", { name: "Pacientes", level: 1 })).toBeVisible();
    await expect(page.getByRole("table", { name: "Expedientes odontológicos" })).toBeVisible();
  });

  test("sin sesión, la URL del módulo lleva al login", async ({ page }) => {
    await page.goto(PATIENTS_URL);

    await expect(page).toHaveURL(/\/login/);
  });

  for (const role of ["reception", "dentalAdmin"] as const) {
    test.describe(`${role === "reception" ? "Recepción" : "Administración"} (sin permisos clínicos)`, () => {
      test.use({ storageState: storageStateFor(role) });

      test("no ve Odontología en el menú", async ({ page }) => {
        await page.goto("/citas");

        const nav = page.getByRole("navigation", { name: "Principal" });
        await expect(nav.getByRole("link", { name: "Agenda" })).toBeVisible();
        await expect(nav.getByText("Odontología")).toHaveCount(0);
      });

      test("entrando por URL ve un aviso de permiso, sin datos clínicos", async ({ page }) => {
        await page.goto(PATIENTS_URL);

        await expect(page.getByText("No tienes permiso para ver esta información.")).toBeVisible();
        await expect(page.getByRole("table")).toHaveCount(0);
      });
    });
  }

  test.describe("Empresa sin el módulo activo", () => {
    test.use({ storageState: storageStateFor("motorsAdmin") });

    test("la URL del módulo redirige a la agenda y el menú no lo muestra", async ({ page }) => {
      await page.goto(PATIENTS_URL);

      await expect(page).toHaveURL(/\/citas/);
      await expect(page.getByRole("navigation", { name: "Principal" }).getByText("Odontología")).toHaveCount(0);
    });
  });
});
