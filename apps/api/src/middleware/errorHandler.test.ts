// apps/api/src/middleware/errorHandler.test.ts
import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from './errorHandler.js';
import { NotFoundError, ValidationError } from '../lib/errors.js';

/**
 * Construye un `res` mínimo con `status().json()` encadenables y espiables,
 * suficiente para probar el middleware sin levantar una app Express real.
 */
function createMockRes() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res as unknown as Response;
}

const req = {} as Request;
const next = vi.fn();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('errorHandler', () => {
  it('traduce un AppError con details a su status, code, message y details', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createMockRes();
    const details = [{ field: 'email', message: 'Formato de correo inválido' }];
    const error = new ValidationError(details);

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no son válidos',
        details,
      },
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith(error);
  });

  it('omite la clave details cuando el AppError no la lleva', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createMockRes();
    const error = new NotFoundError();

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error).not.toHaveProperty('details');
    expect(body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'El recurso solicitado no existe',
      },
    });
  });

  it('responde 500 INTERNAL_ERROR con mensaje genérico para un Error inesperado, sin exponer el mensaje original', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createMockRes();
    const error = new Error('secret sql fragment: SELECT * FROM users WHERE ...');

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('secret sql fragment');
    expect(consoleErrorSpy).toHaveBeenCalledWith(error);
  });

  it('maneja sin fallar un valor no-Error lanzado, respondiendo 500 INTERNAL_ERROR', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = createMockRes();
    const thrown = 'boom, esto no es un Error';

    expect(() => errorHandler(thrown, req, res, next)).not.toThrow();

    expect(res.status).toHaveBeenCalledWith(500);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: expect.any(String),
      },
    });
    expect(consoleErrorSpy).toHaveBeenCalledWith(thrown);
  });
});
