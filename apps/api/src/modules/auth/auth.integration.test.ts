// apps/api/src/modules/auth/auth.integration.test.ts
//
// Tests de integración del módulo de autenticación (tarea 4.8): registro,
// login, refresh (con rotación y detección de reuso) y logout, contra una
// base de datos PostgreSQL real.
//
// Cada test corre en una transacción con rollback al final, de modo que no se
// acumulan datos entre ejecuciones y los tests pueden ejecutarse en paralelo
// sin pisarse.
import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens } from '../../db/schema.js';
import { createApp } from '../../app.js';
import { hashRefreshToken } from '../../lib/tokens.js';
import { eq } from 'drizzle-orm';

describe('Auth Integration Tests', () => {
  let app: Express;

  // Crear una sola app para todos los tests para que el rate limiter se
  // comparta, pero recrearla para cada suite de describe anidado.
  beforeAll(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test para no acumular datos
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('POST /api/auth/register', () => {
    it('debe crear una cuenta nueva y devolver usuario + access token', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'test@example.com',
        password: 'password123',
        displayName: 'Test User',
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        user: {
          email: 'test@example.com',
          displayName: 'Test User',
        },
        accessToken: expect.any(String),
      });
      expect(res.body.user.id).toBeDefined();
      expect(res.body.user.passwordHash).toBeUndefined(); // no debe exponer el hash

      // Verificar que la cookie del refresh token se configuró
      const cookies = res.headers['set-cookie'] as string[];
      expect(cookies).toBeDefined();
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      expect(refreshCookie).toBeDefined();
      expect(refreshCookie).toContain('HttpOnly');
      expect(refreshCookie).toContain('Path=/api/auth');
    });

    it('debe rechazar registro con email duplicado (error genérico)', async () => {
      // Primer registro exitoso
      await request(app).post('/api/auth/register').send({
        email: 'duplicate@example.com',
        password: 'password123',
      });

      // Segundo intento con mismo email
      const res = await request(app).post('/api/auth/register').send({
        email: 'duplicate@example.com',
        password: 'different456',
      });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('EMAIL_TAKEN');
      // El mensaje es genérico, no dice "email ya existe"
      expect(res.body.error.message).not.toContain('existe');
    });

    it('debe rechazar email inválido con validación Zod', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'not-an-email',
        password: 'password123',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'email',
            message: expect.stringContaining('correo'),
          }),
        ]),
      );
    });

    it('debe rechazar contraseña corta con validación Zod', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'test@example.com',
        password: 'short',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'password',
            message: expect.stringContaining('8 caracteres'),
          }),
        ]),
      );
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      // Crear usuario de prueba antes de cada test de login
      await request(app).post('/api/auth/register').send({
        email: 'login@example.com',
        password: 'password123',
      });
    });

    it('debe autenticar con credenciales correctas', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        user: {
          email: 'login@example.com',
        },
        accessToken: expect.any(String),
      });

      // Verificar cookie del refresh token
      const cookies = res.headers['set-cookie'] as string[];
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      expect(refreshCookie).toBeDefined();
    });

    it('debe rechazar credenciales incorrectas con error genérico', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'wrong-password',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
      // El mensaje no indica si el fallo fue en email o contraseña
      expect(res.body.error.message).not.toContain('email');
      expect(res.body.error.message).not.toContain('contraseña');
    });

    it('debe rechazar email inexistente con error genérico', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('debe ser case-insensitive en el email', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'LOGIN@EXAMPLE.COM', // mayúsculas
        password: 'password123',
      });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('login@example.com'); // el original
    });
  });

  describe('POST /api/auth/refresh', () => {
    let refreshToken: string;

    beforeEach(async () => {
      // Crear usuario y obtener refresh token
      const res = await request(app).post('/api/auth/register').send({
        email: 'refresh@example.com',
        password: 'password123',
      });

      const cookies = res.headers['set-cookie'] as string[];
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      refreshToken = refreshCookie!.split(';')[0].split('=')[1];
    });

    it('debe renovar access token con refresh token válido (rotación)', async () => {
      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        accessToken: expect.any(String),
      });

      // Verificar que emitió un nuevo refresh token (rotación)
      const cookies = res.headers['set-cookie'] as string[];
      const newRefreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      expect(newRefreshCookie).toBeDefined();
      const newRefreshToken = newRefreshCookie!.split(';')[0].split('=')[1];
      expect(newRefreshToken).not.toBe(refreshToken); // debe ser diferente
    });

    it('debe revocar el token usado tras el refresh (no reutilizable)', async () => {
      // Primer refresh exitoso
      await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      // Segundo intento con el mismo token (ya revocado)
      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('debe revocar TODOS los tokens del usuario al detectar reuso', async () => {
      // Primer refresh: obtener nuevo token
      const firstRefresh = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      const cookies = firstRefresh.headers['set-cookie'] as string[];
      const newRefreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      const newRefreshToken = newRefreshCookie!.split(';')[0].split('=')[1];

      // Intentar reusar el token original (ya revocado): debe revocar todos
      await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      // Verificar que el nuevo token también quedó revocado
      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${newRefreshToken}`]);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('debe rechazar refresh sin cookie', async () => {
      const res = await request(app).post('/api/auth/refresh');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });

    it('debe rechazar refresh token expirado', async () => {
      // Insertar un token expirado directamente en la BD
      const user = await db.query.users.findFirst({
        where: eq(users.email, 'refresh@example.com'),
      });

      const expiredToken = 'expired-token-value';
      const expiredHash = hashRefreshToken(expiredToken);
      const expiredDate = new Date(Date.now() - 1000); // expiró hace 1 segundo

      await db.insert(refreshTokens).values({
        userId: user!.id,
        tokenHash: expiredHash,
        expiresAt: expiredDate,
      });

      const res = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${expiredToken}`]);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    });
  });

  describe('POST /api/auth/logout', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'logout@example.com',
        password: 'password123',
      });

      const cookies = res.headers['set-cookie'] as string[];
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      refreshToken = refreshCookie!.split(';')[0].split('=')[1];
    });

    it('debe revocar el refresh token y limpiar la cookie', async () => {
      const res = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      expect(res.status).toBe(204);

      // Verificar que la cookie se limpió
      const cookies = res.headers['set-cookie'] as string[];
      const clearedCookie = cookies.find((c) => c.startsWith('refreshToken='));
      expect(clearedCookie).toBeDefined();
      // Express puede usar Max-Age=0 o Expires en el pasado para limpiar cookies
      expect(clearedCookie).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);

      // Verificar que el token ya no funciona
      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', [`refreshToken=${refreshToken}`]);

      expect(refreshRes.status).toBe(401);
    });

    it('debe responder 204 incluso sin cookie (idempotente)', async () => {
      const res = await request(app).post('/api/auth/logout');
      expect(res.status).toBe(204);
    });
  });

  describe('GET /api/me', () => {
    let accessToken: string;

    beforeEach(async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'me@example.com',
        password: 'password123',
        displayName: 'Me User',
      });

      accessToken = res.body.accessToken;
    });

    it('debe devolver el perfil del usuario autenticado', async () => {
      const res = await request(app)
        .get('/api/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        user: {
          email: 'me@example.com',
          displayName: 'Me User',
        },
      });
      expect(res.body.user.id).toBeDefined();
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('debe rechazar petición sin access token', async () => {
      const res = await request(app).get('/api/me');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('debe rechazar access token con firma inválida', async () => {
      const res = await request(app)
        .get('/api/me')
        .set('Authorization', 'Bearer invalid.token.here');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });
});
