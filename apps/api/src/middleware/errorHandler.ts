// apps/api/src/middleware/errorHandler.ts
//
// Middleware de error final de Express (sección "Error Handling" del
// diseño). Traduce un `AppError` a la respuesta JSON
// `{error: {code, message, details?}}`; cualquier otra excepción se responde
// como `500 INTERNAL_ERROR` con un mensaje genérico, sin exponer el mensaje
// original ni la traza, que pueden contener fragmentos de SQL o rutas de
// archivos.
//
// En Express 5 las promesas rechazadas dentro de un handler `async` llegan
// aquí solas (sin necesidad de `asyncHandler`), así que este middleware es el
// único lugar donde se decide la forma final de cualquier error de la API.
// Debe montarse el último en `app.ts` (tarea 3.6).
import type { ErrorRequestHandler } from 'express';
import { isAppError } from '../lib/errors.js';

/** Mensaje genérico para cualquier error no previsto (nunca el original). */
const INTERNAL_ERROR_MESSAGE = 'Ha ocurrido un error interno, inténtalo de nuevo más tarde';

/**
 * Registra la traza completa en el servidor. Centralizado en una función para
 * que sea el único punto que toque `console.error` y los tests puedan
 * espiarlo sin acoplarse a más detalles.
 */
function logError(err: unknown): void {
  console.error(err);
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  logError(err);

  if (isAppError(err)) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  // Cualquier error no modelado como `AppError` (bug, fallo de la base de
  // datos, etc.) se trata como interno: el cliente solo recibe código y un
  // mensaje genérico, nunca `err.message` ni la traza.
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: INTERNAL_ERROR_MESSAGE,
    },
  });
};
