// apps/api/src/lib/cursor.ts
//
// Funciones de codificación y decodificación de cursores de paginación (tarea
// 5.2). El cursor es `base64url(updatedAt.toISOString() + '|' + id)`.
//
// Un cursor corrupto o no decodificable produce un error `INVALID_CURSOR`
// (400), nunca un resultado silenciosamente vacío.
import { AppError } from './errors.js';

/**
 * `400 INVALID_CURSOR` -- el cursor no puede decodificarse o tiene formato
 * inválido.
 */
export class InvalidCursorError extends AppError {
  constructor() {
    super('INVALID_CURSOR', 400, 'El cursor de paginación es inválido');
    this.name = 'InvalidCursorError';
  }
}

/**
 * Codifica un cursor de paginación desde updatedAt e id.
 */
export function encodeCursor(updatedAt: Date, id: string): string {
  const payload = `${updatedAt.toISOString()}|${id}`;
  return Buffer.from(payload, 'utf-8').toString('base64url');
}

/**
 * Decodifica un cursor de paginación a { updatedAt, id }.
 * Lanza InvalidCursorError si el cursor es inválido.
 */
export function decodeCursor(cursor: string): { updatedAt: Date; id: string } {
  try {
    const payload = Buffer.from(cursor, 'base64url').toString('utf-8');
    const [updatedAtStr, id] = payload.split('|');

    if (!updatedAtStr || !id) {
      throw new InvalidCursorError();
    }

    const updatedAt = new Date(updatedAtStr);
    if (isNaN(updatedAt.getTime())) {
      throw new InvalidCursorError();
    }

    return { updatedAt, id };
  } catch (err) {
    if (err instanceof InvalidCursorError) {
      throw err;
    }
    throw new InvalidCursorError();
  }
}
