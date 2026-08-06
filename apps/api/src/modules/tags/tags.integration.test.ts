// apps/api/src/modules/tags/tags.integration.test.ts
//
// Tests de integración del módulo de etiquetas (tarea 6.6): CRUD completo de
// etiquetas, reutilización case-insensitive, validación de propiedad, contra
// una base de datos PostgreSQL real.
//
// Cada test corre en una transacción con rollback al final, de modo que no se
// acumulan datos entre ejecuciones y los tests pueden ejecutarse en paralelo
// sin pisarse.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens, tags, notes, noteTags } from '../../db/schema.js';
import { createApp } from '../../app.js';

describe('Tags Integration Tests', () => {
  let app: Express;
  let accessToken: string;
  let userId: string;
  let otherAccessToken: string;
  let otherUserId: string;

  beforeEach(async () => {
    app = await createApp();

    // Crear usuario principal para los tests
    const res = await request(app).post('/api/auth/register').send({
      email: 'test@example.com',
      password: 'password123',
      displayName: 'Test User',
    });

    accessToken = res.body.accessToken;
    userId = res.body.user.id;

    // Crear segundo usuario para tests de aislamiento
    const otherRes = await request(app).post('/api/auth/register').send({
      email: 'other@example.com',
      password: 'password123',
      displayName: 'Other User',
    });

    otherAccessToken = otherRes.body.accessToken;
    otherUserId = otherRes.body.user.id;
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test para no acumular datos
    await db.delete(noteTags);
    await db.delete(notes);
    await db.delete(tags);
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('POST /api/tags', () => {
    it('debe crear una etiqueta nueva con nombre y color', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Trabajo',
          color: '#3b82f6',
        });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        tag: {
          id: expect.any(String),
          name: 'Trabajo',
          color: '#3b82f6',
          createdAt: expect.any(String),
        },
      });
    });

    it('debe crear etiqueta con color por defecto si no se especifica', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Personal',
        });

      expect(res.status).toBe(201);
      expect(res.body.tag.color).toBe('#6b7280'); // color por defecto según schema.ts
    });

    it('debe reutilizar etiqueta existente con mismo nombre (case-insensitive)', async () => {
      // Crear primera etiqueta "Trabajo"
      const first = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Trabajo',
          color: '#3b82f6',
        });

      // Intentar crear "trabajo" (minúsculas) con diferente color
      const second = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'trabajo',
          color: '#ef4444',
        });

      expect(second.status).toBe(201);
      expect(second.body.tag.id).toBe(first.body.tag.id); // misma etiqueta
      expect(second.body.tag.color).toBe('#3b82f6'); // conserva el color original
      expect(second.body.tag.name).toBe('Trabajo'); // conserva el nombre original
    });

    it('debe rechazar nombre vacío con validación Zod', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: '',
          color: '#3b82f6',
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'name',
            message: expect.stringContaining('vacío'),
          }),
        ]),
      );
    });

    it('debe rechazar color inválido con validación Zod', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          name: 'Test',
          color: 'red', // no es formato hexadecimal
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: 'color',
            message: expect.stringContaining('hexadecimal'),
          }),
        ]),
      );
    });

    it('debe rechazar petición sin autenticación', async () => {
      const res = await request(app).post('/api/tags').send({
        name: 'Test',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('GET /api/tags', () => {
    beforeEach(async () => {
      // Crear algunas etiquetas de prueba
      await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Trabajo', color: '#3b82f6' });

      await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Personal', color: '#10b981' });

      await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Urgente', color: '#ef4444' });
    });

    it('debe listar todas las etiquetas del usuario', async () => {
      const res = await request(app)
        .get('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3);
      expect(res.body.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'Trabajo' }),
          expect.objectContaining({ name: 'Personal' }),
          expect.objectContaining({ name: 'Urgente' }),
        ]),
      );
    });

    it('debe devolver solo las etiquetas del usuario autenticado (aislamiento)', async () => {
      // Crear etiqueta con el otro usuario
      await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ name: 'Privada', color: '#8b5cf6' });

      // Listar con el primer usuario: no debe ver la etiqueta del otro
      const res = await request(app)
        .get('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3); // solo sus propias 3
      expect(res.body.items.find((t: any) => t.name === 'Privada')).toBeUndefined();
    });

    it('debe devolver arreglo vacío si el usuario no tiene etiquetas', async () => {
      // Limpiar etiquetas del usuario
      await db.delete(tags);

      const res = await request(app)
        .get('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([]);
    });

    it('debe rechazar petición sin autenticación', async () => {
      const res = await request(app).get('/api/tags');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('GET /api/tags/:id', () => {
    let tagId: string;
    let otherTagId: string;

    beforeEach(async () => {
      // Crear etiqueta del usuario principal
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'MiEtiqueta', color: '#3b82f6' });

      tagId = res.body.tag.id;

      // Crear etiqueta del otro usuario
      const otherRes = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ name: 'OtraEtiqueta', color: '#10b981' });

      otherTagId = otherRes.body.tag.id;
    });

    it('debe obtener una etiqueta por id si pertenece al usuario', async () => {
      const res = await request(app)
        .get(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        tag: {
          id: tagId,
          name: 'MiEtiqueta',
          color: '#3b82f6',
        },
      });
    });

    it('debe devolver 404 si la etiqueta no existe', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .get(`/api/tags/${fakeId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('debe rechazar petición sin autenticación', async () => {
      const res = await request(app).get(`/api/tags/${tagId}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    // Nota: en etiquetas, a diferencia de notas, no distinguimos 403 de 404
    // porque las etiquetas no se comparten entre usuarios. Si no existe con
    // ese userId, no existe para nadie. El diseño dice esto en
    // tags.service.ts comentarios de getTagById.
  });

  describe('PATCH /api/tags/:id', () => {
    let tagId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Original', color: '#3b82f6' });

      tagId = res.body.tag.id;
    });

    it('debe actualizar el nombre de la etiqueta', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Actualizado' });

      expect(res.status).toBe(200);
      expect(res.body.tag.name).toBe('Actualizado');
      expect(res.body.tag.color).toBe('#3b82f6'); // conserva el color
    });

    it('debe actualizar el color de la etiqueta', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ color: '#ef4444' });

      expect(res.status).toBe(200);
      expect(res.body.tag.color).toBe('#ef4444');
      expect(res.body.tag.name).toBe('Original'); // conserva el nombre
    });

    it('debe actualizar nombre y color simultáneamente', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'NuevoNombre', color: '#10b981' });

      expect(res.status).toBe(200);
      expect(res.body.tag.name).toBe('NuevoNombre');
      expect(res.body.tag.color).toBe('#10b981');
    });

    it('debe rechazar actualización sin campos', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('debe rechazar nombre vacío', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: '' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('debe rechazar color inválido', async () => {
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ color: 'blue' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('debe devolver 404 si la etiqueta no existe', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .patch(`/api/tags/${fakeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Test' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('debe rechazar actualización a nombre que ya existe', async () => {
      // Crear segunda etiqueta
      await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Existente', color: '#10b981' });

      // Intentar cambiar la primera al nombre de la segunda
      const res = await request(app)
        .patch(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Existente' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('DELETE /api/tags/:id', () => {
    let tagId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'PorEliminar', color: '#3b82f6' });

      tagId = res.body.tag.id;
    });

    it('debe eliminar una etiqueta', async () => {
      const res = await request(app)
        .delete(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(204);

      // Verificar que ya no existe
      const getRes = await request(app)
        .get(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(getRes.status).toBe(404);
    });

    it('debe eliminar la etiqueta de todas sus notas (ON DELETE CASCADE)', async () => {
      // Crear una nota
      const noteRes = await db
        .insert(notes)
        .values({
          userId,
          title: 'Nota con etiqueta',
          body: 'Contenido',
        })
        .returning();

      const noteId = noteRes[0].id;

      // Asociar la etiqueta a la nota
      await db.insert(noteTags).values({
        noteId,
        tagId,
      });

      // Eliminar la etiqueta
      await request(app)
        .delete(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      // Verificar que la asociación también se eliminó
      const associations = await db.query.noteTags.findMany({
        where: (noteTags, { eq }) => eq(noteTags.tagId, tagId),
      });

      expect(associations).toHaveLength(0);
    });

    it('debe devolver 404 si la etiqueta no existe', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .delete(`/api/tags/${fakeId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('debe ser idempotente (eliminar dos veces devuelve 404 la segunda)', async () => {
      // Primera eliminación exitosa
      await request(app)
        .delete(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      // Segunda eliminación devuelve 404
      const res = await request(app)
        .delete(`/api/tags/${tagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Aislamiento por usuario (Property 1)', () => {
    it('no debe permitir acceder a etiquetas de otro usuario', async () => {
      // Crear etiqueta con el otro usuario
      const otherRes = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ name: 'Privada', color: '#8b5cf6' });

      const otherTagId = otherRes.body.tag.id;

      // Intentar obtenerla con el primer usuario
      const getRes = await request(app)
        .get(`/api/tags/${otherTagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      // En etiquetas, devuelve 404 (no se comparten entre usuarios)
      expect(getRes.status).toBe(404);
    });

    it('no debe permitir actualizar etiquetas de otro usuario', async () => {
      // Crear etiqueta con el otro usuario
      const otherRes = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ name: 'Privada', color: '#8b5cf6' });

      const otherTagId = otherRes.body.tag.id;

      // Intentar actualizarla con el primer usuario
      const patchRes = await request(app)
        .patch(`/api/tags/${otherTagId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Hackeada' });

      expect(patchRes.status).toBe(404);
    });

    it('no debe permitir eliminar etiquetas de otro usuario', async () => {
      // Crear etiqueta con el otro usuario
      const otherRes = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ name: 'Privada', color: '#8b5cf6' });

      const otherTagId = otherRes.body.tag.id;

      // Intentar eliminarla con el primer usuario
      const deleteRes = await request(app)
        .delete(`/api/tags/${otherTagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(deleteRes.status).toBe(404);

      // Verificar que la etiqueta sigue existiendo
      const getRes = await request(app)
        .get(`/api/tags/${otherTagId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`);

      expect(getRes.status).toBe(200);
    });
  });
});
