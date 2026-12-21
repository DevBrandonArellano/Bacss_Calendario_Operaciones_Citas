import {
  BarChart3,
  Bell,
  Bike,
  Briefcase,
  CalendarDays,
  Clock,
  CreditCard,
  FlaskConical,
  HeartPulse,
  Smile,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  UserCog,
  Users,
  Wrench,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Si se indica, la entrada solo aparece a quien tenga ese permiso (el backend lo exige igual). */
  permission?: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const CORE_SECTIONS: NavSection[] = [
  {
    title: "Operación",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/citas", label: "Agenda", icon: CalendarDays },
      { to: "/clientes", label: "Clientes", icon: Users },
      { to: "/pagos", label: "Pagos", icon: CreditCard },
      { to: "/reportes", label: "Reportes", icon: BarChart3 },
    ],
  },
  {
    title: "Configuración",
    items: [
      { to: "/servicios", label: "Servicios", icon: Briefcase },
      { to: "/profesionales", label: "Profesionales", icon: UserCog },
      { to: "/horarios", label: "Horarios", icon: Clock },
      { to: "/auditoria", label: "Auditoría", icon: ShieldCheck, permission: "audit:read" },
    ],
  },
];

/** Secciones que solo aparecen si la organización tiene el módulo activo. */
export const MODULE_SECTIONS: { code: string; section: NavSection }[] = [
  {
    code: "moto",
    section: {
      title: "Taller",
      items: [
        { to: "/motos", label: "Motos", icon: Bike },
        { to: "/ordenes-trabajo", label: "Órdenes de trabajo", icon: Wrench },
      ],
    },
  },
  {
    code: "laboratory",
    section: {
      title: "Laboratorio",
      items: [
        { to: "/laboratorio/pacientes", label: "Pacientes", icon: HeartPulse },
        { to: "/laboratorio/pedidos", label: "Pedidos de laboratorio", icon: FlaskConical },
      ],
    },
  },
  {
    code: "dental",
    section: {
      title: "Odontología",
      // La historia clínica es solo del personal clínico: recepción y administración no ven la sección.
      items: [{ to: "/odontologia/pacientes", label: "Pacientes", icon: Smile, permission: "dental_records:read" }],
    },
  },
  {
    code: "store",
    section: {
      title: "Tienda",
      items: [
        { to: "/tienda/productos", label: "Productos", icon: Package },
        { to: "/tienda/pedidos", label: "Pedidos de tienda", icon: ShoppingBag },
      ],
    },
  },
  {
    code: "legal",
    section: { title: "Legal", items: [{ to: "/legal/casos", label: "Casos", icon: Scale }] },
  },
];

export const UTILITY_SECTION: NavSection = {
  title: "General",
  items: [
    { to: "/notificaciones", label: "Notificaciones", icon: Bell },
    { to: "/buscar", label: "Buscar", icon: Search },
  ],
};

/** Quita las entradas sin permiso y las secciones que quedan vacías. */
export function visibleSections(sections: NavSection[], can: (permission: string) => boolean): NavSection[] {
  return sections
    .map((section) => ({ ...section, items: section.items.filter((item) => !item.permission || can(item.permission)) }))
    .filter((section) => section.items.length > 0);
}

/** Títulos de pantallas que no están en el menú (formularios, detalles). */
const EXTRA_PAGE_TITLES: Record<string, string> = {
  "/citas/nueva": "Nueva cita",
  "/clientes/nuevo": "Nuevo cliente",
};

const ALL_MENU_ITEMS: NavItem[] = [
  ...CORE_SECTIONS,
  ...MODULE_SECTIONS.map(({ section }) => section),
  UTILITY_SECTION,
].flatMap((section) => section.items);

/** Título contextual para la barra superior y el título del documento. */
export function pageTitleFor(pathname: string): string {
  const exact = EXTRA_PAGE_TITLES[pathname] ?? ALL_MENU_ITEMS.find((item) => item.to === pathname)?.label;
  if (exact) return exact;
  // Subrutas (p. ej. /clientes/123/editar) heredan el título de su sección.
  const parent = [...ALL_MENU_ITEMS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname.startsWith(`${item.to}/`));
  return parent?.label ?? "Bacss Citas";
}
