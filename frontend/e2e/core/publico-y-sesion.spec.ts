import { expect, test } from "@playwright/test";

import { DEMO_PASSWORD, expectPage, mainNav, USERS } from "../support";

test.describe("Páginas públicas", () => {
  test("la portada lleva a funcionalidades, a negocios y al login", async ({ page }) => {
    await page.goto("/");
    await expectPage(page, /Software de agendamiento de citas/);

    await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Funcionalidades" }).click();
    await expectPage(page, /Funciones para gestionar citas/);

    await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Para negocios" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.getByRole("link", { name: "Iniciar sesión" }).first().click();
    await expectPage(page, "Iniciar sesión");
  });

  test("«Saltar al contenido» lleva el foco al contenido principal", async ({ page }) => {
    await page.goto("/");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  });
});

test.describe("Sesión", () => {
  test("con credenciales incorrectas avisa sin jerga y no entra", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(USERS.motorsAdmin);
    await page.getByLabel("Contraseña").fill("contraseña-equivocada");
    await page.getByRole("button", { name: "Ingresar" }).click();

    await expect(page.getByText("La combinación de credenciales no tiene una cuenta activa")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("una ruta privada pide login, vuelve a ella al entrar, sobrevive a recargar y se cierra la sesión", async ({ page }) => {
    await page.goto("/clientes");
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel("Email").fill(USERS.motorsAdmin);
    await page.getByLabel("Contraseña").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/clientes$/);
    await expectPage(page, "Clientes");

    await page.reload();
    await expectPage(page, "Clientes");

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/citas");
    await expect(page).toHaveURL(/\/login/);
    await expect(mainNav(page)).toHaveCount(0);
  });
});
