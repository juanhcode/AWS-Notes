// apps/api/src/app.test.ts
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { env } from './env.js';

describe('createApp', () => {
  it('devuelve una instancia de Express nueva en cada llamada', () => {
    const appA = createApp();
    const appB = createApp();

    expect(appA).not.toBe(appB);
  });

  it('aplica cabeceras de seguridad de helmet en la respuesta', async () => {
    const app = createApp();

    const response = await request(app).get('/cualquier-ruta');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('responde a las peticiones CORS del origen configurado con credentials', async () => {
    const app = createApp();

    const response = await request(app)
      .get('/cualquier-ruta')
      .set('Origin', env.CORS_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(env.CORS_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('parsea un cuerpo JSON sin lanzar, aunque la ruta no exista (404 de Express)', async () => {
    const app = createApp();

    const response = await request(app)
      .post('/cualquier-ruta')
      .send({ hello: 'world' })
      .set('Content-Type', 'application/json');

    expect(response.status).toBe(404);
  });

  it('errorHandler está montado: un JSON malformado se traduce a {error: {code, message}} en vez de HTML por defecto', async () => {
    // Sin rutas de dominio montadas aún (llegarán en 4.6, 5.5, 6.4...), el
    // error de parseo de express.json() es el único que puede alcanzar a
    // errorHandler en esta app. Verifica que errorHandler está enganchado
    // como middleware final, no solo importado.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp();

    const response = await request(app)
      .post('/cualquier-ruta')
      .set('Content-Type', 'application/json')
      .send('{esto no es json válido');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: expect.any(String),
      },
    });
    expect(response.headers['content-type']).toMatch(/json/);
  });
});
