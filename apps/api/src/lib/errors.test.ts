// apps/api/src/lib/errors.test.ts
import { describe, expect, it } from 'vitest';
import {
  AppError,
  ForbiddenError,
  isAppError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from './errors.js';

describe('AppError', () => {
  it('expone code, statusCode, message y details', () => {
    const details = { foo: 'bar' };
    const error = new AppError('SOME_ERROR', 418, 'algo pasó', details);

    expect(error.code).toBe('SOME_ERROR');
    expect(error.statusCode).toBe(418);
    expect(error.message).toBe('algo pasó');
    expect(error.details).toBe(details);
    expect(error).toBeInstanceOf(Error);
  });

  it('details es opcional', () => {
    const error = new AppError('SOME_ERROR', 418, 'algo pasó');
    expect(error.details).toBeUndefined();
  });
});

describe('ValidationError', () => {
  it('usa code VALIDATION_ERROR y statusCode 400', () => {
    const error = new ValidationError();

    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.statusCode).toBe(400);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });

  it('tiene un mensaje por defecto sensato', () => {
    const error = new ValidationError();
    expect(error.message).toBe('Los datos enviados no son válidos');
  });

  it('lleva el arreglo de detalles por campo', () => {
    const details = [{ field: 'email', message: 'Formato de correo inválido' }];
    const error = new ValidationError(details);

    expect(error.details).toEqual(details);
  });

  it('acepta un mensaje personalizado', () => {
    const error = new ValidationError(undefined, 'mensaje personalizado');
    expect(error.message).toBe('mensaje personalizado');
  });
});

describe('UnauthenticatedError', () => {
  it('usa code UNAUTHENTICATED y statusCode 401', () => {
    const error = new UnauthenticatedError();

    expect(error.code).toBe('UNAUTHENTICATED');
    expect(error.statusCode).toBe(401);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });

  it('tiene un mensaje por defecto sensato', () => {
    const error = new UnauthenticatedError();
    expect(error.message.length).toBeGreaterThan(0);
  });
});

describe('ForbiddenError', () => {
  it('usa code FORBIDDEN y statusCode 403', () => {
    const error = new ForbiddenError();

    expect(error.code).toBe('FORBIDDEN');
    expect(error.statusCode).toBe(403);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });

  it('no expone ningún detalle que pueda filtrar información del recurso', () => {
    const error = new ForbiddenError();
    expect(error.details).toBeUndefined();
  });
});

describe('NotFoundError', () => {
  it('usa code NOT_FOUND y statusCode 404', () => {
    const error = new NotFoundError();

    expect(error.code).toBe('NOT_FOUND');
    expect(error.statusCode).toBe(404);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });

  it('acepta un mensaje personalizado', () => {
    const error = new NotFoundError('no encontrado');
    expect(error.message).toBe('no encontrado');
  });
});

describe('RateLimitedError', () => {
  it('usa code RATE_LIMITED y statusCode 429', () => {
    const error = new RateLimitedError();

    expect(error.code).toBe('RATE_LIMITED');
    expect(error.statusCode).toBe(429);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
  });
});

describe('isAppError', () => {
  it('devuelve true para instancias de AppError y sus subclases', () => {
    expect(isAppError(new AppError('X', 500, 'x'))).toBe(true);
    expect(isAppError(new ValidationError())).toBe(true);
    expect(isAppError(new NotFoundError())).toBe(true);
  });

  it('devuelve false para errores comunes o valores arbitrarios', () => {
    expect(isAppError(new Error('boom'))).toBe(false);
    expect(isAppError('boom')).toBe(false);
    expect(isAppError(null)).toBe(false);
    expect(isAppError(undefined)).toBe(false);
  });
});
