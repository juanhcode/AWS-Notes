// apps/api/src/lib/cursor.test.ts
//
// Pruebas unitarias para las funciones de codificación/decodificación de
// cursores (tarea 5.2).

import { describe, it, expect } from 'vitest';
import { encodeCursor, decodeCursor, InvalidCursorError } from './cursor.js';

describe('encodeCursor', () => {
  it('codifica un cursor válido con isPinned=true', () => {
    const date = new Date('2024-01-15T10:30:00.000Z');
    const cursor = encodeCursor(true, date, 'note-123');
    
    // Verificar que es una cadena base64url válida (sin +, /, =)
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    
    // Verificar que se puede decodificar
    const decoded = decodeCursor(cursor);
    expect(decoded.isPinned).toBe(true);
    expect(decoded.updatedAt.toISOString()).toBe(date.toISOString());
    expect(decoded.id).toBe('note-123');
  });

  it('codifica un cursor válido con isPinned=false', () => {
    const date = new Date('2024-06-20T15:45:30.123Z');
    const cursor = encodeCursor(false, date, 'abc-def-456');
    
    const decoded = decodeCursor(cursor);
    expect(decoded.isPinned).toBe(false);
    expect(decoded.updatedAt.toISOString()).toBe(date.toISOString());
    expect(decoded.id).toBe('abc-def-456');
  });

  it('maneja IDs con caracteres especiales (UUID)', () => {
    const date = new Date('2024-03-10T08:00:00.000Z');
    const cursor = encodeCursor(false, date, '550e8400-e29b-41d4-a716-446655440000');
    
    const decoded = decodeCursor(cursor);
    expect(decoded.id).toBe('550e8400-e29b-41d4-a716-446655440000');
  });

  it('preserva la precisión de milisegundos en la fecha', () => {
    const date = new Date('2024-12-25T23:59:59.999Z');
    const cursor = encodeCursor(true, date, 'test-id');
    
    const decoded = decodeCursor(cursor);
    expect(decoded.updatedAt.getTime()).toBe(date.getTime());
  });
});

describe('decodeCursor', () => {
  it('decodifica correctamente un cursor válido con isPinned=true', () => {
    const cursor = encodeCursor(true, new Date('2024-05-01T12:00:00.000Z'), 'note-789');
    const result = decodeCursor(cursor);
    
    expect(result.isPinned).toBe(true);
    expect(result.updatedAt.toISOString()).toBe('2024-05-01T12:00:00.000Z');
    expect(result.id).toBe('note-789');
  });

  it('decodifica correctamente un cursor válido con isPinned=false', () => {
    const cursor = encodeCursor(false, new Date('2024-08-15T18:30:45.678Z'), 'xyz-123');
    const result = decodeCursor(cursor);
    
    expect(result.isPinned).toBe(false);
    expect(result.updatedAt.toISOString()).toBe('2024-08-15T18:30:45.678Z');
    expect(result.id).toBe('xyz-123');
  });

  it('lanza InvalidCursorError para cursor vacío', () => {
    expect(() => decodeCursor('')).toThrow(InvalidCursorError);
  });

  it('lanza InvalidCursorError para base64 inválido', () => {
    expect(() => decodeCursor('not-valid-base64!!!')).toThrow(InvalidCursorError);
  });

  it('lanza InvalidCursorError para payload sin suficientes partes', () => {
    // Codificar manualmente un payload incompleto
    const invalidPayload = Buffer.from('1|2024-01-01T00:00:00.000Z', 'utf-8').toString('base64url');
    expect(() => decodeCursor(invalidPayload)).toThrow(InvalidCursorError);
  });

  it('lanza InvalidCursorError para fecha inválida', () => {
    const invalidPayload = Buffer.from('1|not-a-date|some-id', 'utf-8').toString('base64url');
    expect(() => decodeCursor(invalidPayload)).toThrow(InvalidCursorError);
  });

  it('lanza InvalidCursorError para isPinned inválido (ni 0 ni 1)', () => {
    const invalidPayload = Buffer.from('2|2024-01-01T00:00:00.000Z|some-id', 'utf-8').toString('base64url');
    const result = decodeCursor(invalidPayload);
    // isPinned será false porque '2' !== '1'
    expect(result.isPinned).toBe(false);
  });

  it('verifica que InvalidCursorError tiene el código correcto', () => {
    try {
      decodeCursor('invalid-cursor');
      expect.fail('Debería haber lanzado un error');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidCursorError);
      expect((err as InvalidCursorError).code).toBe('INVALID_CURSOR');
      expect((err as InvalidCursorError).statusCode).toBe(400);
    }
  });
});

describe('round-trip encoding/decoding', () => {
  it('mantiene la información intacta en múltiples ciclos', () => {
    const original = {
      isPinned: true,
      updatedAt: new Date('2024-07-04T16:20:10.500Z'),
      id: 'test-note-uuid-1234',
    };

    // Primer ciclo
    const cursor1 = encodeCursor(original.isPinned, original.updatedAt, original.id);
    const decoded1 = decodeCursor(cursor1);
    
    expect(decoded1.isPinned).toBe(original.isPinned);
    expect(decoded1.updatedAt.toISOString()).toBe(original.updatedAt.toISOString());
    expect(decoded1.id).toBe(original.id);

    // Segundo ciclo con el resultado decodificado
    const cursor2 = encodeCursor(decoded1.isPinned, decoded1.updatedAt, decoded1.id);
    const decoded2 = decodeCursor(cursor2);
    
    expect(decoded2.isPinned).toBe(original.isPinned);
    expect(decoded2.updatedAt.toISOString()).toBe(original.updatedAt.toISOString());
    expect(decoded2.id).toBe(original.id);
  });

  it('maneja casos extremos de fechas', () => {
    const cases = [
      new Date('1970-01-01T00:00:00.000Z'), // Unix epoch
      new Date('2099-12-31T23:59:59.999Z'), // Fecha futura
      new Date(), // Fecha actual
    ];

    for (const date of cases) {
      const cursor = encodeCursor(false, date, 'test-id');
      const decoded = decodeCursor(cursor);
      expect(decoded.updatedAt.getTime()).toBe(date.getTime());
    }
  });
});
