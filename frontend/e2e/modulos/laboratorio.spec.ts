import { expect, test, type Page } from "@playwright/test";

import { confirmDialog, expectPage, randomDocument, storageStateFor, uniqueSuffix } from "../support";

async function registerPatientAndOrder(page: Page) {
  const lastName = `Prueba ${uniqueSuffix()}`;
  const patient = `Marta ${lastName}`;
  await page.goto("/laboratorio/pacientes/nuevo");
  await page.getByLabel("Nombre").fill("Marta");
  await page.getByLabel("Apellido").fill(lastName);
  await page.getByLabel("Documento").fill(randomDocument());
  await page.getByLabel("Fecha de nacimiento").fill("1985-04-12");
  await page.getByLabel("Sexo").selectOption({ label: "Femenino" });
  await page.getByRole("button", { name: "Registrar paciente" }).click();
  await expect(page).toHaveURL(/\/laboratorio\/pacientes$/);

  await page.goto("/laboratorio/pedidos");
  const form = page.getByRole("form", { name: "Nuevo pedido" });
  await form.getByLabel("Paciente").fill(lastName);
  await page.getByRole("button", { name: new RegExp(patient) }).click();
  await form.getByLabel("Profesional que solicita").selectOption({ label: "Andrea Bioquímica" });
  await form.getByLabel("Código de la prueba 1").fill("GLU001");
  await form.getByLabel("Nombre de la prueba 1").fill("Glucosa en ayunas");
  await form.getByRole("button", { name: "Agregar otra prueba" }).click();
  await form.getByLabel("Código de la prueba 2").fill("COL001");
  await form.getByLabel("Nombre de la prueba 2").fill("Colesterol total");
  await form.getByRole("button", { name: "Crear pedido" }).click();
  // Al crear, la app abre el detalle del pedido.
  await expectPage(page, `Pedido de ${patient}`);
  return patient;
}

test.describe("Laboratorio clínico", () => {
  test.describe("Administración del laboratorio", () => {
    test.use({ storageState: storageStateFor("labAdmin") });

    test("un pedido no se crea con una prueba a medio llenar", async ({ page }) => {
      await page.goto("/laboratorio/pedidos");
      const form = page.getByRole("form", { name: "Nuevo pedido" });
      await form.getByLabel("Código de la prueba 1").fill("SOLO-CODIGO");

      await form.getByRole("button", { name: "Crear pedido" }).click();

      await expect(form.getByText("Cada prueba necesita código y nombre.")).toBeVisible();
      await expect(form.getByText("Elige el paciente.")).toBeVisible();
      await expect(form.getByText("Elige quién solicita el pedido.")).toBeVisible();
    });

    test("procesa una prueba hasta el resultado, pero no puede validarlo (separación de funciones)", async ({ page }) => {
      await registerPatientAndOrder(page);
      await page.getByRole("link", { name: "Gestionar Glucosa en ayunas" }).click();
      await expectPage(page, "GLU001 · Glucosa en ayunas");

      await page.getByRole("button", { name: "Marcar esperando toma de muestra" }).click();
      const sample = page.getByRole("form", { name: "Registrar muestra" });
      await sample.getByRole("button", { name: "Registrar muestra" }).click();
      await expect(sample.getByLabel("Tipo de muestra")).toHaveAttribute("aria-invalid", "true");
      await sample.getByLabel("Tipo de muestra").fill("Sangre venosa");
      await sample.getByRole("button", { name: "Registrar muestra" }).click();
      await page.getByRole("button", { name: "Iniciar procesamiento" }).click();

      const result = page.getByRole("form", { name: "Registrar resultado" });
      await result.getByLabel("Valor").fill("92");
      await result.getByLabel("Unidad").fill("mg/dL");
      await result.getByLabel("Rango de referencia").fill("70-100");
      await result.getByRole("button", { name: /Registrar resultado|Guardar/ }).click();

      await expect(page.getByText("Resultado disponible").first()).toBeVisible();
      await expect(page.getByText("Solo quien tiene permiso para validar resultados clínicos puede hacerlo.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Validar resultado" })).toHaveCount(0);
    });
  });

  test.describe("Profesional del laboratorio", () => {
    test.use({ storageState: storageStateFor("labProfessional") });

    test("valida el resultado con confirmación y lo entrega", async ({ page }) => {
      await registerPatientAndOrder(page);
      await page.getByRole("link", { name: "Gestionar Colesterol total" }).click();

      await page.getByRole("button", { name: "Marcar esperando toma de muestra" }).click();
      await page.getByLabel("Tipo de muestra").fill("Sangre venosa");
      await page.getByRole("form", { name: "Registrar muestra" }).getByRole("button", { name: "Registrar muestra" }).click();
      await page.getByRole("button", { name: "Iniciar procesamiento" }).click();
      const result = page.getByRole("form", { name: "Registrar resultado" });
      await result.getByLabel("Valor").fill("180");
      await result.getByLabel("Unidad").fill("mg/dL");
      await result.getByRole("button", { name: /Registrar resultado|Guardar/ }).click();

      await page.getByRole("button", { name: "Validar resultado" }).click();
      await confirmDialog(page, "Validar resultado", "Validar");
      await expect(page.getByText("Validado").first()).toBeVisible();
      await page.getByRole("button", { name: "Marcar como entregado" }).click();

      await expect(page.getByText("Esta prueba llegó a su estado final.")).toBeVisible();
    });
  });

  test.describe("Recepción de otra empresa", () => {
    test.use({ storageState: storageStateFor("motorsAdmin") });

    test("una empresa sin el módulo no entra al laboratorio", async ({ page }) => {
      await page.goto("/laboratorio/pedidos");

      await expect(page).toHaveURL(/\/citas/);
    });
  });
});
