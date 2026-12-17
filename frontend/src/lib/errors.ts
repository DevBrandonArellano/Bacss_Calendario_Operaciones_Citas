import axios from "axios";

import { ApiError } from "@/api/client";

/**
 * Traducción de errores a mensajes para personas (docs/error-handling.md).
 * Las decisiones se toman por `code` (contrato estable del backend), nunca por el texto.
 */

const NETWORK_MESSAGE = "No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.";
const UNAVAILABLE_MESSAGE = "El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.";
const FORBIDDEN_LOAD_MESSAGE = "No tienes permiso para ver esta información.";
const GENERIC_LOAD_MESSAGE = "Comprueba tu conexión e inténtalo de nuevo.";

/** Código usado en el frontend cuando la petición ni siquiera obtuvo respuesta. */
export const NETWORK_ERROR_CODE = "network_error";

export function httpStatusOf(error: unknown): number | undefined {
  if (error instanceof ApiError) return error.status;
  if (axios.isAxiosError(error)) return error.response?.status;
  return undefined;
}

/** La petición no llegó al servidor o no hubo respuesta (sin internet, servidor apagado, CORS, timeout). */
export function isNetworkError(error: unknown): boolean {
  return axios.isAxiosError(error) && !error.response;
}

/** Código estable del error: el del backend, `network_error`, o undefined si no se sabe. */
export function errorCode(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.code;
  if (isNetworkError(error)) return NETWORK_ERROR_CODE;
  return undefined;
}

/** Fragmento corto y dictable de un request_id; con él se filtra la auditoría y se buscan los logs. */
export function shortRequestId(requestId: string): string {
  return requestId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** Código de soporte de un error del backend, para que el usuario lo comparta con soporte. */
export function supportCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || !error.requestId) return undefined;
  return shortRequestId(error.requestId);
}

function unexpectedMessage(error: ApiError): string {
  const code = supportCode(error);
  const base = "Ocurrió un error inesperado.";
  return code ? `${base} Si se repite, comparte este código con soporte: ${code}.` : `${base} Inténtalo de nuevo.`;
}

/** Mensaje apto para mostrar al usuario: el del backend (ya en español) o uno claro según la causa, nunca texto técnico. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === "internal_error") return unexpectedMessage(error);
    return error.message || fallback;
  }
  if (isNetworkError(error)) return NETWORK_MESSAGE;
  const status = httpStatusOf(error);
  if (status !== undefined && status >= 500) return UNAVAILABLE_MESSAGE;
  return fallback;
}

/** Descripción para un recurso que no pudo cargarse (ResourceView): explica la causa real. */
export function describeLoadError(error: unknown): string {
  if (isForbidden(error)) return FORBIDDEN_LOAD_MESSAGE;
  return errorMessage(error, GENERIC_LOAD_MESSAGE);
}

/** 403: el usuario está autenticado pero no tiene permiso (distinto de un fallo de red o de «sin datos»). */
export function isForbidden(error: unknown): boolean {
  return httpStatusOf(error) === 403;
}

/** 409: el servidor rechazó la operación por un conflicto (p. ej. horario ocupado, transición inválida). */
export function isConflict(error: unknown): boolean {
  return httpStatusOf(error) === 409;
}
