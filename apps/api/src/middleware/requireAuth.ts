// apps/api/src/middleware/requireAuth.ts
//
// Middleware que protege rutas extrayendo y verificando el Bearer token del
// encabezado Authorization (tarea 4.4). Si el token es válido, inyecta el
// `userId` en `req` para que los controladores lo usen sin repetir la lógica
// de verificación. Si falla, responde 401 UNAUTHENTICATED.
//
// Uso típico:
//
//   router.get('/notes', requireAuth, notesController.list);
//   router.post('/notes', requireAuth, notesController.create);
//
// Dentro del controlador se accede al usuario autenticado con `req.userId`.

import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { verifyAccessToken } from '../lib/tokens.js';
import { UnauthenticatedError } from '../lib/errors.js';

/**
 * Extensión del tipo `Request` de Express para incluir el `userId` inyectado
 * por este middleware. Los controladores que montan este middleware pueden
 * asumir que `req.userId` existe y está validado.
 */
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/**
 * Middleware de autenticación. Extrae el Bearer token del encabezado
 * `Authorization`, lo verifica con `verifyAccessToken` y, si es válido,
 * inyecta `req.userId`. Si el token falta, es inválido o ha expirado, lanza
 * `UnauthenticatedError` que `errorHandler.ts` traduce a 401.
 *
 * Nota sobre `TokenExpiredError`: el módulo de autenticación (tarea 4.x)
 * definirá una subclase propia `TokenExpiredError` con código `TOKEN_EXPIRED`
 * que el frontend interpreta para disparar el refresh. Aquí capturamos
 * `jwt.TokenExpiredError` (de la librería jsonwebtoken) y la envolvemos en
 * `UnauthenticatedError` genérica. Una vez exista la clase de dominio
 * `TokenExpiredError`, se sustituye esta línea.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    throw new UnauthenticatedError('Falta el encabezado de autenticación');
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    throw new UnauthenticatedError('Formato de autenticación inválido, se esperaba "Bearer <token>"');
  }

  const token = parts[1];

  try {
    const payload = verifyAccessToken(token);
    req.userId = payload.userId;
    next();
  } catch (error) {
    // Si el token ha expirado, jsonwebtoken lanza `jwt.TokenExpiredError`.
    // En el futuro, cuando exista `TokenExpiredError` de dominio (código
    // `TOKEN_EXPIRED`), se lanzará esa en lugar de `UnauthenticatedError`
    // genérica, para que el frontend dispare el refresh automático.
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthenticatedError('El token de acceso ha expirado');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UnauthenticatedError('Token de acceso inválido');
    }
    // Cualquier otro error (inesperado) se propaga tal cual para que
    // `errorHandler.ts` lo envuelva como 500 INTERNAL_ERROR.
    throw error;
  }
}
