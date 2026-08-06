// apps/api/src/middleware/validate.test.ts
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { validate } from './validate.js';
import { ValidationError } from '../lib/errors.js';

const res = {} as Response;

describe('validate', () => {
  describe('source por defecto (body)', () => {
    const schema = z.object({
      email: z.string().email(),
      // `age` lleva un valor por defecto para comprobar que el middleware
      // reemplaza `req.body` con el resultado ya normalizado por Zod.
      age: z.number().default(18),
    });

    it('con un body válido, reemplaza req.body con los datos parseados y llama next() sin argumentos', () => {
      const req = { body: { email: 'a@b.com' } } as Request;
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(req.body).toEqual({ email: 'a@b.com', age: 18 });
      expect(next).toHaveBeenCalledWith();
      expect(next).toHaveBeenCalledTimes(1);
    });

    it('con un body inválido en varios campos, llama next() con un ValidationError con un detalle por campo', () => {
      const req = { body: { email: 'no-es-un-correo', age: 'no-es-un-numero' } } as Request;
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'email', message: expect.any(String) }),
          expect.objectContaining({ field: 'age', message: expect.any(String) }),
        ]),
      );
      expect(error.details).toHaveLength(2);
    });

    it('usa el campo "root" cuando el issue no tiene un path (p. ej. el propio body no es un objeto)', () => {
      const req = { body: 'no-es-un-objeto' } as unknown as Request;
      const next = vi.fn();

      validate(schema)(req, res, next);

      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.details).toEqual([expect.objectContaining({ field: 'root' })]);
    });

    it('no reemplaza req.body ni llama next() sin argumentos cuando la validación falla', () => {
      const req = { body: { email: 'no-es-un-correo' } } as Request;
      const originalBody = req.body;
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(req.body).toBe(originalBody);
      expect(next).not.toHaveBeenCalledWith();
    });
  });

  describe('source = query', () => {
    const schema = z.object({
      limit: z.coerce.number().default(20),
    });

    it('con una query válida, reemplaza req.query con los datos parseados (incluyendo coacciones) y llama next()', () => {
      const req = { query: { limit: '5' } } as unknown as Request;
      const next = vi.fn();

      validate(schema, 'query')(req, res, next);

      expect(req.query).toEqual({ limit: 5 });
      expect(next).toHaveBeenCalledWith();
    });

    it('con una query inválida, llama next() con un ValidationError', () => {
      const req = { query: { limit: 'no-es-un-numero' } } as unknown as Request;
      const next = vi.fn();

      validate(schema, 'query')(req, res, next);

      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.details).toEqual([expect.objectContaining({ field: 'limit' })]);
    });
  });

  describe('source = params', () => {
    const schema = z.object({ id: z.uuid() });

    it('con params inválidos, llama next() con un ValidationError con el campo correcto', () => {
      const req = { params: { id: 'no-es-un-uuid' } } as unknown as Request;
      const next = vi.fn();

      validate(schema, 'params')(req, res, next);

      const error = next.mock.calls[0][0];
      expect(error).toBeInstanceOf(ValidationError);
      expect(error.details).toEqual([expect.objectContaining({ field: 'id' })]);
    });
  });
});
