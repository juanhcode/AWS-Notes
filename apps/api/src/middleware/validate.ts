// apps/api/src/middleware/validate.ts
//
// Middleware genérico de validación con Zod (tarea 3.5). Los controladores de
// los módulos siguientes (auth, notes, tags) lo usan para validar
// `req.body` (y, para el listado de notas con filtros/paginación, `req.query`)
// contra los esquemas compartidos de `packages/shared/src/schemas` sin
// acoplar este archivo a ningún esquema concreto.
//
// En caso de error, se propaga con `next(err)` en vez de lanzar de forma
// síncrona: aunque Express 5 captura los `throw` síncronos de un middleware
// normal igual que los de un handler async, usar siempre `next(err)` aquí
// evita cualquier ambigüedad y mantiene el mismo patrón que tendrán otros
// middlewares no-async futuros (p. ej. `requireAuth.ts`, tarea 4.4).
import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError, type ValidationErrorDetail } from '../lib/errors.js';

/** Parte de la petición que se valida: cuerpo, query params o params de ruta. */
type ValidationSource = 'body' | 'query' | 'params';

/**
 * Construye el middleware que valida `req[source]` contra `schema`.
 *
 * En éxito, reemplaza `req[source]` con el resultado ya parseado por Zod
 * (incluyendo valores por defecto o coacciones del esquema) para que el
 * controlador trabaje siempre con datos ya normalizados.
 *
 * En fallo, traduce los `issues` de Zod a `ValidationErrorDetail[]` (campo +
 * mensaje) y delega la respuesta al `errorHandler` vía `next(new
 * ValidationError(details))`.
 */
export function validate(schema: ZodType, source: ValidationSource = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const details: ValidationErrorDetail[] = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'root',
        message: issue.message,
      }));
      next(new ValidationError(details));
      return;
    }

    // Para 'body' y 'params', podemos asignar directamente.
    // Para 'query', necesitamos usar Object.assign porque es de solo lectura
    if (source === 'query') {
      Object.assign(req.query, result.data);
    } else {
      (req as any)[source] = result.data;
    }
    next();
  };
}
