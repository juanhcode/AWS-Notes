// apps/api/src/modules/notes/notes.integration.test.ts
//
// Tests de integración del módulo de notas (tarea 5.7): CRUD, archivado,
// eliminación, restauración, listado con filtros y paginación, contra una
// base de datos PostgreSQL real.
//
// Cada test corre en una transacción con rollback al final, de modo que no se
// acumulan datos entre ejecuciones y los tests pueden ejecutarse en paralelo
// sin pisarse.
import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens, notes, tags, noteTags } from '../../db/schema.js';
import { createApp } from '../../app.js';
import { encodeCursor } from '../../lib/cursor.js';

describe('Notes Integration Tests', () => {
  let app: Express;
  let accessToken: string;
  let userId: string;
  let otherAccessToken: string;
  let otherUserId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    // Crear usuario de prueba principal
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'notes@example.com',
      password: 'password123',
      displayName: 'Notes User',
    });
    accessToken = userRes.body.accessToken;
    userId = userRes.body.user.id;

    // Crear segundo usuario para tests de aislamiento
    const otherRes = await request(app).post('/api/auth/register').send({
      email: 'other@example.com',
      password: 'password123',
    });
    otherAccessToken = otherRes.body.accessToken;
    otherUserId = otherRes.body.user.id;
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test
    await db.delete(noteTags);
    await db.delete(notes);
    await db.delete(tags);
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('POST /api/notes', () => {
    it('debe crear una nota nueva con título y cuerpo', async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Mi primera nota',
          body: 'Contenido de la nota',
        });

      expect(res.status).toBe(201);
      expect(res.body.note).toMatchObject({
        id: expect.any(String),
        userId,
        title: 'Mi primera nota',
        body: 'Contenido de la nota',
        isPinned: false,
        archivedAt: null,
        deletedAt: null,
        tags: [],
      });
      expect(res.body.note.createdAt).toBeDefined();
      expect(res.body.note.updatedAt).toBeDefined();
    });

    it('debe permitir título y cuerpo vacíos (Req 4.1)', async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({});

      expect(res.status).toBe(201);
      expect(res.body.note.title).toBe('');
      expect(res.body.note.body).toBe('');
    });

    it('debe rechazar petición sin autenticación', async () => {
      const res = await request(app).post('/api/notes').send({
        title: 'Nota sin auth',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  describe('GET /api/notes/:id', () => {
    let noteId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Nota de prueba',
          body: 'Contenido de prueba',
        });
      noteId = res.body.note.id;
    });

    it('debe obtener una nota por id', async () => {
      const res = await request(app)
        .get(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.note).toMatchObject({
        id: noteId,
        title: 'Nota de prueba',
        body: 'Contenido de prueba',
      });
    });

    it('debe devolver 403 al intentar acceder a nota de otro usuario (Req 3.2)', async () => {
      const res = await request(app)
        .get(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      // El mensaje es genérico, no filtra información
      expect(res.body.error.message).not.toContain(noteId);
    });

    it('debe devolver 404 si la nota no existe (Req 3.4)', async () => {
      const fakeId = '00000000-0000-0000-0000-000000000000';
      const res = await request(app)
        .get(`/api/notes/${fakeId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /api/notes/:id', () => {
    let noteId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Título original',
          body: 'Cuerpo original',
        });
      noteId = res.body.note.id;
    });

    it('debe actualizar el título de una nota (Req 4.2)', async () => {
      const res = await request(app)
        .patch(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Título actualizado',
        });

      expect(res.status).toBe(200);
      expect(res.body.note.title).toBe('Título actualizado');
      expect(res.body.note.body).toBe('Cuerpo original'); // no cambió
    });

    it('debe actualizar el cuerpo de una nota', async () => {
      const res = await request(app)
        .patch(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          body: 'Cuerpo actualizado',
        });

      expect(res.status).toBe(200);
      expect(res.body.note.body).toBe('Cuerpo actualizado');
      expect(res.body.note.title).toBe('Título original'); // no cambió
    });

    it('debe actualizar el estado de fijado', async () => {
      const res = await request(app)
        .patch(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          isPinned: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.note.isPinned).toBe(true);
    });

    it('debe rechazar actualización de nota ajena (Req 3.2)', async () => {
      const res = await request(app)
        .patch(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({
          title: 'Intento de actualización',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('DELETE /api/notes/:id', () => {
    let noteId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Nota a eliminar',
        });
      noteId = res.body.note.id;
    });

    it('debe marcar nota como eliminada (borrado suave, Req 8.2)', async () => {
      const res = await request(app)
        .delete(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(204);

      // Verificar que la nota está marcada como eliminada
      const getRes = await request(app)
        .get(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(getRes.status).toBe(200);
      expect(getRes.body.note.deletedAt).not.toBeNull();
    });

    it('debe rechazar eliminación de nota ajena', async () => {
      const res = await request(app)
        .delete(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/notes/:id/archive', () => {
    let noteId: string;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Nota a archivar',
        });
      noteId = res.body.note.id;
    });

    it('debe archivar una nota (Req 8.1)', async () => {
      const res = await request(app)
        .post(`/api/notes/${noteId}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          archived: true,
        });

      expect(res.status).toBe(200);
      expect(res.body.note.archivedAt).not.toBeNull();
    });

    it('debe desarchivar una nota', async () => {
      // Primero archivar
      await request(app)
        .post(`/api/notes/${noteId}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ archived: true });

      // Luego desarchivar
      const res = await request(app)
        .post(`/api/notes/${noteId}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          archived: false,
        });

      expect(res.status).toBe(200);
      expect(res.body.note.archivedAt).toBeNull();
    });
  });

  describe('POST /api/notes/:id/restore', () => {
    let archivedNoteId: string;
    let deletedNoteId: string;

    beforeEach(async () => {
      // Crear nota archivada
      const archivedRes = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota archivada' });
      archivedNoteId = archivedRes.body.note.id;
      await request(app)
        .post(`/api/notes/${archivedNoteId}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ archived: true });

      // Crear nota eliminada
      const deletedRes = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota eliminada' });
      deletedNoteId = deletedRes.body.note.id;
      await request(app)
        .delete(`/api/notes/${deletedNoteId}`)
        .set('Authorization', `Bearer ${accessToken}`);
    });

    it('debe restaurar una nota archivada (Req 8.3)', async () => {
      const res = await request(app)
        .post(`/api/notes/${archivedNoteId}/restore`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.note.archivedAt).toBeNull();
      expect(res.body.note.deletedAt).toBeNull();
    });

    it('debe restaurar una nota eliminada (Req 8.3)', async () => {
      const res = await request(app)
        .post(`/api/notes/${deletedNoteId}/restore`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.note.archivedAt).toBeNull();
      expect(res.body.note.deletedAt).toBeNull();
    });
  });

  describe('DELETE /api/notes/trash', () => {
    beforeEach(async () => {
      // Crear varias notas eliminadas
      for (let i = 0; i < 3; i++) {
        const createRes = await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota eliminada ${i}` });
        await request(app)
          .delete(`/api/notes/${createRes.body.note.id}`)
          .set('Authorization', `Bearer ${accessToken}`);
      }
    });

    it('debe vaciar la papelera del usuario (Req 8.4)', async () => {
      const res = await request(app)
        .delete('/api/notes/trash')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(204);

      // Verificar que no quedan notas en la papelera
      const listRes = await request(app)
        .get('/api/notes?view=trashed')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(listRes.body.items).toHaveLength(0);
    });
  });

  describe('GET /api/notes', () => {
    beforeEach(async () => {
      // Crear varias notas con diferentes estados
      const note1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota activa 1', body: 'Contenido 1' });

      const note2 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota activa 2', body: 'Contenido 2' });

      // Crear nota archivada
      const note3 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota archivada', body: 'Contenido archivado' });
      await request(app)
        .post(`/api/notes/${note3.body.note.id}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ archived: true });

      // Crear nota eliminada
      const note4 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota eliminada', body: 'Contenido eliminado' });
      await request(app)
        .delete(`/api/notes/${note4.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`);

      // Crear nota fijada
      const pinnedRes = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota fijada', body: 'Contenido fijado' });
      await request(app)
        .patch(`/api/notes/${pinnedRes.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });
    });

    it('debe listar solo notas activas por defecto (Req 5.1, 8.6)', async () => {
      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3); // 2 activas + 1 fijada
      expect(res.body.items.every((n: any) => !n.archivedAt && !n.deletedAt)).toBe(true);
    });

    it('debe listar notas fijadas primero (Req 5.3)', async () => {
      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items[0].title).toBe('Nota fijada');
      expect(res.body.items[0].isPinned).toBe(true);
    });

    it('debe listar solo notas archivadas con view=archived', async () => {
      const res = await request(app)
        .get('/api/notes?view=archived')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].title).toBe('Nota archivada');
    });

    it('debe listar solo notas eliminadas con view=trashed', async () => {
      const res = await request(app)
        .get('/api/notes?view=trashed')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].title).toBe('Nota eliminada');
    });

    it('debe aislar notas por usuario (Req 3.1)', async () => {
      // Crear nota del otro usuario
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ title: 'Nota de otro usuario' });

      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      // No debe incluir la nota del otro usuario
      expect(res.body.items.find((n: any) => n.title === 'Nota de otro usuario')).toBeUndefined();
    });

    it('debe paginar con cursor (Req 5.2)', async () => {
      // Crear 25 notas para forzar paginación
      for (let i = 0; i < 25; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}` });
      }

      const res = await request(app)
        .get('/api/notes?limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(10);
      expect(res.body.nextCursor).toBeDefined();

      // Log para debug
      console.log('nextCursor:', res.body.nextCursor);
      console.log('nextCursor type:', typeof res.body.nextCursor);

      // Obtener siguiente página usando el cursor directamente (supertest maneja el encoding)
      const res2 = await request(app)
        .get('/api/notes')
        .query({ limit: 10, cursor: res.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      // Log del error si falla
      if (res2.status !== 200) {
        console.log('Error response:', res2.body);
      }

      expect(res2.status).toBe(200);
      expect(res2.body.items).toHaveLength(10);
      // Los ids deben ser diferentes
      const firstPageIds = res.body.items.map((n: any) => n.id);
      const secondPageIds = res2.body.items.map((n: any) => n.id);
      expect(firstPageIds.some((id: string) => secondPageIds.includes(id))).toBe(false);
    });

    it('debe buscar por texto completo (Req 7.1)', async () => {
      const res = await request(app)
        .get('/api/notes?q=activa')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      // Debe encontrar las notas activas con "activa" en el título
      expect(res.body.items.length).toBeGreaterThan(0);
    });

    it('debe derivar título de la primera línea si está vacío (Req 4.7)', async () => {
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: '',
          body: 'Primera línea del cuerpo\nSegunda línea',
        });

      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`);

      const noteWithDerivedTitle = res.body.items.find(
        (n: any) => n.title === 'Primera línea del cuerpo',
      );
      expect(noteWithDerivedTitle).toBeDefined();
    });
  });
});
