import { AlertTriangle } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  failed: boolean;
}

/**
 * Red de seguridad para errores de programación al pintar una pantalla (o un
 * bundle que no se pudo descargar tras un despliegue). Sin ella React deja la
 * página en blanco; con ella el usuario ve qué pasó y cómo seguir, y el resto
 * de la aplicación (menú, cabecera) sigue funcionando.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Solo a la consola del navegador: nunca se muestra texto técnico al usuario.
    console.error("Error al pintar la pantalla", error, info.componentStack);
  }

  private retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <EmptyState
        tone="error"
        icon={AlertTriangle}
        title="Esta pantalla tuvo un problema"
        description="No perdiste ningún dato guardado. Reintenta; si el problema sigue, recarga la página."
        actions={
          <>
            <Button size="sm" variant="primary" onClick={this.retry}>
              Reintentar
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
              Recargar la página
            </Button>
          </>
        }
      />
    );
  }
}
