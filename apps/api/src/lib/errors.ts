// apps/api/src/lib/errors.ts
//
// Jerarquía de errores de dominio (sección "Error Handling" del diseño). Los
// servicios lanzan estas clases cuando algo sale mal por una razón de negocio
// conocida; `middleware/errorHandler.ts` (tarea 3.4) es el único lugar que las
// traduce a la respuesta JSON `{error: {code, message, details?}}`.
//
// `AppError` se deja deliberadamente genérica (código, estado HTTP, mensaje y
// detalles opcionales) para que módulos posteriores (auth, notes) puedan
// añadir sus propias subclases -- `TokenExpiredError`, `InvalidCredentialsError`,
// `EmailTakenError`, `InvalidCursorError`, etc. -- sin tocar este archivo.

/**
 * Detalle de un campo inválido, tal como aparece en el arreglo `details` de
 * un `ValidationError` (ver ejemplo de respuesta en el diseño).
 */
export type ValidationErrorDetail = {
  field: string;
  message: string;
};

/**
 * Base de todos los errores de dominio conocidos. `code` es el identificador
 * estable que ve el cliente (p. ej. `VALIDATION_ERROR`); `statusCode` es el
 * HTTP que le corresponde según la tabla del diseño.
 *
 * `details` queda como `unknown` en la base para no atar la clase a la forma
 * que usa `ValidationError`: otros errores futuros (p. ej. `RATE_LIMITED` con
 * un `retryAfter`) pueden llevar una forma distinta.
 */
export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(code: string, statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * `400 VALIDATION_ERROR` -- falla un esquema Zod (Req 1.3). `details` lleva
 * el arreglo de campo/mensaje que `middleware/validate.ts` (tarea 3.5)
 * construye a partir de los `issues` de Zod.
 */
export class ValidationError extends AppError {
  constructor(
    details?: ValidationErrorDetail[],
    message = 'Los datos enviados no son válidos',
  ) {
    super('VALIDATION_ERROR', 400, message, details);
    this.name = 'ValidationError';
  }
}

/**
 * `401 UNAUTHENTICATED` -- sin token o con firma inválida. No confundir con
 * `TOKEN_EXPIRED` (que módulos posteriores definirán aparte): aquí el token
 * ni siquiera es válido, no es que haya caducado.
 */
export class UnauthenticatedError extends AppError {
  constructor(message = 'Es necesario autenticarse para acceder a este recurso') {
    super('UNAUTHENTICATED', 401, message);
    this.name = 'UnauthenticatedError';
  }
}

/**
 * `403 FORBIDDEN` -- el recurso existe pero pertenece a otro usuario (Req
 * 3.2, 3.5). El mensaje se mantiene genérico y fijo a propósito: según la
 * sección "Cómo se distingue 403 de 404" del diseño, la respuesta no debe
 * filtrar nada sobre el recurso ni su propietario, así que el constructor no
 * acepta `details`.
 */
export class ForbiddenError extends AppError {
  constructor() {
    super('FORBIDDEN', 403, 'No tienes permiso para acceder a este recurso');
    this.name = 'ForbiddenError';
  }
}

/**
 * `404 NOT_FOUND` -- el `id` no existe para nadie (Req 3.4).
 */
export class NotFoundError extends AppError {
  constructor(message = 'El recurso solicitado no existe') {
    super('NOT_FOUND', 404, message);
    this.name = 'NotFoundError';
  }
}

/**
 * `429 RATE_LIMITED` -- se superó el límite de intentos (Req 1.5), p. ej. en
 * las rutas de autenticación.
 */
export class RateLimitedError extends AppError {
  constructor(message = 'Se ha superado el límite de intentos, prueba de nuevo más tarde') {
    super('RATE_LIMITED', 429, message);
    this.name = 'RateLimitedError';
  }
}

/**
 * Distingue un `AppError` (error de dominio conocido, con código y estado
 * HTTP ya decididos) de cualquier otra excepción inesperada. La usará
 * `errorHandler.ts` para decidir si traduce el error tal cual o lo envuelve
 * como `500 INTERNAL_ERROR` sin exponer su mensaje original.
 */
export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
