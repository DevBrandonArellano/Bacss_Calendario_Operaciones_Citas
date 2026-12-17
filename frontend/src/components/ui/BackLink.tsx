import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

import { buttonStyles } from "@/components/ui/buttonStyles";

/** Enlace «Volver a …» de las pantallas de detalle y formularios. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={buttonStyles({ variant: "ghost", size: "sm", className: "mb-4 -ml-3" })}>
      <ArrowLeft className="size-4" aria-hidden="true" />
      {label}
    </Link>
  );
}
