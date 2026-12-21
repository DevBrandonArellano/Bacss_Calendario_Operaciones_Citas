import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { readData, storageStateFor, type Role } from "../support";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

interface Screen {
  name: string;
  role: Role | null;
  /** Ruta, o función que llega a la pantalla (detalles cuyo id no se conoce de antemano). */
  open: string | ((page: Page) => Promise<void>);
}

const firstLink = (route: string, name: RegExp) => async (page: Page) => {
  await page.goto(route);
  await page.getByRole("link", { name }).first().click();
};

/** Todas las pantallas del programa, cada una con el rol que la usa en el seed demo. */
const SCREENS: Screen[] = [
  { name: "Portada pública", role: null, open: "/" },
  { name: "Funcionalidades", role: null, open: "/funcionalidades" },
  { name: "Login", role: null, open: "/login" },
  { name: "Dashboard", role: "motorsAdmin", open: "/dashboard" },
  { name: "Agenda (semana)", role: "motorsAdmin", open: "/citas" },
  { name: "Agenda (mes)", role: "motorsAdmin", open: "/citas?view=month" },
  { name: "Nueva cita", role: "motorsAdmin", open: "/citas/nueva" },
  { name: "Clientes", role: "motorsAdmin", open: "/clientes" },
  { name: "Nuevo cliente", role: "motorsAdmin", open: "/clientes/nuevo" },
  { name: "Historial del cliente", role: "motorsAdmin", open: firstLink("/clientes", /^Historial de/) },
  { name: "Servicios", role: "motorsAdmin", open: "/servicios" },
  { name: "Nuevo servicio", role: "motorsAdmin", open: "/servicios/nuevo" },
  { name: "Profesionales", role: "motorsAdmin", open: "/profesionales" },
  { name: "Nuevo profesional", role: "motorsAdmin", open: "/profesionales/nuevo" },
  { name: "Horarios", role: "motorsAdmin", open: "/horarios" },
  { name: "Bloqueos", role: "motorsAdmin", open: "/horarios?vista=bloqueos" },
  { name: "Pagos", role: "motorsAdmin", open: "/pagos" },
  { name: "Notificaciones", role: "motorsAdmin", open: "/notificaciones" },
  { name: "Reportes", role: "motorsAdmin", open: "/reportes" },
  { name: "Auditoría", role: "motorsAdmin", open: "/auditoria" },
  { name: "Búsqueda", role: "motorsAdmin", open: "/buscar?q=Carlos" },
  { name: "Motos", role: "motorsAdmin", open: "/motos" },
  { name: "Nueva moto", role: "motorsAdmin", open: "/motos/nueva" },
  { name: "Historial de la moto", role: "motorsAdmin", open: firstLink("/motos", /^Historial de/) },
  { name: "Órdenes de trabajo", role: "motorsAdmin", open: "/ordenes-trabajo" },
  { name: "Orden de trabajo", role: "motorsAdmin", open: firstLink("/ordenes-trabajo", /^Ver detalle de la orden de/) },
  { name: "Pacientes de laboratorio", role: "labAdmin", open: "/laboratorio/pacientes" },
  { name: "Nuevo paciente de laboratorio", role: "labAdmin", open: "/laboratorio/pacientes/nuevo" },
  { name: "Pedidos de laboratorio", role: "labAdmin", open: "/laboratorio/pedidos" },
  { name: "Pedido de laboratorio", role: "labAdmin", open: firstLink("/laboratorio/pedidos", /^Ver detalle del pedido de/) },
  {
    name: "Prueba de laboratorio",
    role: "labAdmin",
    open: async (page) => {
      await firstLink("/laboratorio/pedidos", /^Ver detalle del pedido de/)(page);
      await page.getByRole("link", { name: /^Gestionar/ }).first().click();
    },
  },
  { name: "Productos", role: "storeAdmin", open: "/tienda/productos" },
  { name: "Nuevo producto", role: "storeAdmin", open: "/tienda/productos/nuevo" },
  { name: "Editar producto", role: "storeAdmin", open: firstLink("/tienda/productos", /^Editar/) },
  { name: "Pedidos de la tienda", role: "storeAdmin", open: "/tienda/pedidos" },
  { name: "Pedido de la tienda", role: "storeAdmin", open: firstLink("/tienda/pedidos", /^Ver detalle del pedido de/) },
  { name: "Casos legales", role: "legalAdmin", open: "/legal/casos" },
  { name: "Caso legal", role: "legalAdmin", open: firstLink("/legal/casos", /^Ver/) },
  { name: "Pacientes de odontología", role: "dentist", open: "/odontologia/pacientes" },
  { name: "Abrir expediente", role: "dentist", open: "/odontologia/pacientes/nuevo" },
  ...["Resumen", "Antecedentes", "Documentos"].map<Screen>((tab) => ({
    name: `Ficha odontológica (${tab})`,
    role: "dentist",
    open: async (page) => {
      await page.goto(`/odontologia/pacientes/${readData().withRecord.recordId}`);
      await page.getByRole("tab", { name: tab }).click();
    },
  })),
  { name: "Sin permiso (recepción en Auditoría)", role: "reception", open: "/auditoria" },
];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`WCAG 2.1 AA, modo ${theme === "light" ? "claro" : "oscuro"}`, () => {
    for (const screen of SCREENS) {
      test.describe(screen.name, () => {
        if (screen.role) test.use({ storageState: storageStateFor(screen.role) });

        test(`${screen.name} sin violaciones`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem("theme-preference", value), theme);
          if (typeof screen.open === "string") {
            await page.goto(screen.open);
            // Si la ruta redirige (p. ej. módulo no cargado), se estaría auditando otra pantalla.
            await expect(page).toHaveURL((url) => url.pathname === screen.open.toString().split("?")[0]);
          } else await screen.open(page);
          await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
          await page.waitForLoadState("networkidle");
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

          await expectNoViolations(page);
        });
      });
    }
  });
}
