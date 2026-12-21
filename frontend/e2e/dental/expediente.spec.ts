import { expect, test } from "@playwright/test";

import { pickCustomer, readData, storageStateFor } from "../support";

test.use({ storageState: storageStateFor("dentist") });

const PATIENTS_URL = "/odontologia/pacientes";

test.describe("Listado y búsqueda de expedientes", () => {
  test("muestra los expedientes del seed con HC, cédula y estado", async ({ page }) => {
    await page.goto(PATIENTS_URL);
    // Cada corrida E2E agrega pacientes: el del seed puede quedar en otra página.
    await page.getByLabel("Buscar").fill("Lucía Mora");

    const row = page.getByRole("row", { name: /Lucía Mora/ });
    await expect(row).toContainText("000001");
    await expect(row).toContainText("1710203040");
    await expect(row).toContainText("Activo");
  });

  test("busca por número de HC, por cédula y por nombre", async ({ page }) => {
    const { withRecord } = readData();
    await page.goto(PATIENTS_URL);
    const search = page.getByLabel("Buscar");
    const table = page.getByRole("table", { name: "Expedientes odontológicos" });

    for (const term of [withRecord.clinicalRecordNumber, withRecord.document, withRecord.name]) {
      await search.fill(term);
      await expect(table.getByRole("row")).toHaveCount(2); // cabecera + resultado
      await expect(table).toContainText(withRecord.name);
    }
  });

  test("una búsqueda sin resultados lo dice claramente", async ({ page }) => {
    await page.goto(PATIENTS_URL);

    await page.getByLabel("Buscar").fill("zzz-no-existe-zzz");

    await expect(page.getByText("Ningún paciente coincide con la búsqueda.")).toBeVisible();
  });

  test("el listado no expone datos clínicos", async ({ page }) => {
    const { withRecord } = readData();
    await page.goto(PATIENTS_URL);
    await page.getByLabel("Buscar").fill(withRecord.clinicalRecordNumber);

    await expect(page.getByRole("table")).toContainText(withRecord.name);
    await expect(page.getByRole("table")).not.toContainText("Látex");
  });
});

test.describe("Abrir expediente", () => {
  test("no deja enviar sin elegir al paciente", async ({ page }) => {
    await page.goto(`${PATIENTS_URL}/nuevo`);

    await page.getByRole("button", { name: "Abrir expediente" }).click();

    await expect(page.getByText("Elige al paciente.")).toBeVisible();
    await expect(page).toHaveURL(`${PATIENTS_URL}/nuevo`);
  });

  test("flujo completo: elige paciente, registra alergias y llega a su ficha", async ({ page }) => {
    const { adult } = readData();
    await page.goto(PATIENTS_URL);
    await page.getByRole("link", { name: "Abrir expediente" }).click();

    await pickCustomer(page, adult.name);
    await page.getByLabel("Alergias").fill("Penicilina");
    await page.getByLabel("Medicación actual").fill("Ibuprofeno ocasional");
    await page.getByLabel("Nombre", { exact: true }).fill("Carlos Prueba");
    await page.getByLabel("Teléfono").fill("0990000000");
    await page.getByRole("button", { name: "Abrir expediente" }).click();

    await expect(page).toHaveURL(/\/odontologia\/pacientes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: adult.name })).toBeVisible();
    await expect(page.getByText(new RegExp(`HC \\d{6} · Cédula ${adult.document} · 35 años`))).toBeVisible();
    await expect(page.getByRole("note", { name: "Alergias" })).toContainText("Penicilina");
    await expect(page.getByText("Carlos Prueba · 0990000000")).toBeVisible();

    // Aparece en el listado con su número de historia.
    await page.getByRole("link", { name: "Volver a pacientes" }).click();
    await page.getByLabel("Buscar").fill(adult.document);
    await expect(page.getByRole("row", { name: new RegExp(adult.name) })).toContainText(/\d{6}/);
  });

  test("un paciente no puede tener dos expedientes: avisa sin perder el formulario", async ({ page }) => {
    const { forDuplicate } = readData();
    for (const attempt of [1, 2]) {
      await page.goto(`${PATIENTS_URL}/nuevo`);
      await pickCustomer(page, forDuplicate.name);
      await page.getByRole("button", { name: "Abrir expediente" }).click();
      if (attempt === 1) await expect(page.getByRole("heading", { name: forDuplicate.name })).toBeVisible();
    }

    await expect(page.getByRole("alert")).toContainText("Este paciente ya tiene un expediente odontológico.");
    await expect(page).toHaveURL(`${PATIENTS_URL}/nuevo`);
  });

  test("para un menor de edad la ficha pide al representante legal", async ({ page }) => {
    const { minor } = readData();
    await page.goto(`${PATIENTS_URL}/nuevo`);
    await pickCustomer(page, minor.name);
    await page.getByLabel("Nombre del representante").fill("Madre Prueba");
    await page.getByLabel("Cédula del representante").fill("0999999999");
    await page.getByLabel("Parentesco del representante").fill("Madre");
    await page.getByRole("button", { name: "Abrir expediente" }).click();

    await expect(page.getByText(/10 años/)).toBeVisible();
    await expect(page.getByText("Madre Prueba · Madre · 0999999999")).toBeVisible();
    await page.getByRole("tab", { name: "Antecedentes" }).click();
    await expect(page.getByText("El paciente es menor de edad: registra a su representante legal.")).toBeVisible();
  });

  test("Cancelar vuelve al listado sin crear nada", async ({ page }) => {
    await page.goto(`${PATIENTS_URL}/nuevo`);

    await page.getByRole("link", { name: "Cancelar" }).click();

    await expect(page).toHaveURL(PATIENTS_URL);
  });
});
