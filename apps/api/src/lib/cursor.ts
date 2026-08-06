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
 * Codifica un cursor de paginación desde isPinned, updatedAt e id.
 */
export function encodeCursor(isPinned: boolean, updatedAt: Date, id: string): string {
  const payload = `${isPinned ? '1' : '0'}|${updatedAt.toISOString()}|${id}`;
  return Buffer.from(payload, 'utf-8').toString('base64url');
}

/**
 * Decodifica un cursor de paginación a { isPinned, updatedAt, id }.
 * Lanza InvalidCursorError si el cursor es inválido.
 */
export function decodeCursor(cursor: string): { isPinned: boolean; updatedAt: Date; id: string } {
  try {
    const payload = Buffer.from(cursor, 'base64url').toString('utf-8');
    const [isPinnedStr, updatedAtStr, id] = payload.split('|');

    if (isPinnedStr === undefined || !updatedAtStr || !id) {
      throw new InvalidCursorError();
    }

    const isPinned = isPinnedStr === '1';
    const updatedAt = new Date(updatedAtStr);
    if (isNaN(updatedAt.getTime())) {
      throw new InvalidCursorError();
    }

    return { isPinned, updatedAt, id };
  } catch (err) {
    if (err instanceof InvalidCursorError) {
      throw err;
    }
    throw new InvalidCursorError();
  }
}
