// apps/api/src/modules/notes/notes.cursor-pagination.test.ts
//
// Tests específicos para verificar la paginación por cursor (tarea 7.2).
// Valida que no haya duplicados ni pérdidas de notas al paginar,
// especialmente con notas fijadas y ordenamiento por tuplas.
//
// Validates: Design Property 3 (Paginación sin pérdidas ni duplicados)
import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens, notes, tags, noteTags } from '../../db/schema.js';
import { createApp } from '../../app.js';
import { sql } from 'drizzle-orm';

describe('Notes Cursor Pagination Tests', () => {
  let app: Express;
  let accessToken: string;
  let userId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    // Crear usuario de prueba
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'pagination@example.com',
      password: 'password123',
      displayName: 'Pagination User',
    });
    accessToken = userRes.body.accessToken;
    userId = userRes.body.user.id;
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test
    await db.delete(noteTags);
    await db.delete(notes);
    await db.delete(tags);
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('Paginación sin duplicados ni pérdidas', () => {
    it('debe paginar sin duplicar notas cuando se recorren todas las páginas', async () => {
      // Crear 25 notas
      const noteIds: string[] = [];
      for (let i = 0; i < 25; i++) {
        const res = await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}`, body: `Contenido ${i}` });
        noteIds.push(res.body.note.id);
      }

      // Recorrer todas las páginas recolectando todos los ids
      const collectedIds: string[] = [];
      let cursor: string | null = null;
      let page = 0;
      const limit = 7; // Usar un límite que no divida exactamente 25

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ limit, ...(cursor && { cursor }) })
          .set('Authorization', `Bearer ${accessToken}`);

        expect(res.status).toBe(200);
        
        const pageIds = res.body.items.map((n: any) => n.id);
        collectedIds.push(...pageIds);
        
        cursor = res.body.nextCursor;
        page++;

        // Protección contra bucle infinito
        expect(page).toBeLessThan(10);
      } while (cursor !== null);

      // Verificar que no hay duplicados
      const uniqueIds = new Set(collectedIds);
      expect(uniqueIds.size).toBe(collectedIds.length);
      
      // Verificar que se recolectaron todas las notas
      expect(collectedIds.length).toBe(25);
      
      // Verificar que todas las notas creadas están en los resultados
      for (const noteId of noteIds) {
        expect(collectedIds).toContain(noteId);
      }
    });

    it('debe mantener el orden correcto con notas fijadas primero', async () => {
      // Crear 3 notas normales
      const normalNote1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Normal 1' });
      
      // Pequeña pausa para asegurar timestamps diferentes
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const normalNote2 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Normal 2' });
      
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const normalNote3 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Normal 3' });

      // Fijar la nota más antigua
      await request(app)
        .patch(`/api/notes/${normalNote1.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });

      // Obtener el listado
      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3);
      
      // La nota fijada debe aparecer primero
      expect(res.body.items[0].id).toBe(normalNote1.body.note.id);
      expect(res.body.items[0].isPinned).toBe(true);
      
      // Las demás en orden descendente por updatedAt
      expect(res.body.items[1].id).toBe(normalNote3.body.note.id);
      expect(res.body.items[2].id).toBe(normalNote2.body.note.id);
    });

    it('debe paginar correctamente con múltiples notas fijadas', async () => {
      // Crear 10 notas, fijar las primeras 3
      const noteIds: string[] = [];
      const pinnedIds: string[] = [];

      for (let i = 0; i < 10; i++) {
        const res = await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}` });
        noteIds.push(res.body.note.id);
        
        if (i < 3) {
          await request(app)
            .patch(`/api/notes/${res.body.note.id}`)
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ isPinned: true });
          pinnedIds.push(res.body.note.id);
        }
        
        // Pequeña pausa para timestamps diferentes
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      // Obtener todas las notas con límite de 5
      const page1 = await request(app)
        .get('/api/notes?limit=5')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.items).toHaveLength(5);
      
      // Las primeras 3 deben ser las fijadas
      expect(page1.body.items[0].isPinned).toBe(true);
      expect(page1.body.items[1].isPinned).toBe(true);
      expect(page1.body.items[2].isPinned).toBe(true);
      
      // Obtener segunda página
      const page2 = await request(app)
        .get('/api/notes')
        .query({ limit: 5, cursor: page1.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      expect(page2.body.items).toHaveLength(5);
      
      // Verificar que no hay duplicados entre páginas
      const page1Ids = page1.body.items.map((n: any) => n.id);
      const page2Ids = page2.body.items.map((n: any) => n.id);
      
      for (const id of page1Ids) {
        expect(page2Ids).not.toContain(id);
      }
    });

    it('debe manejar correctamente notas con el mismo updatedAt', async () => {
      // Crear múltiples notas y forzar el mismo updatedAt con SQL directo
      const noteIds: string[] = [];
      const baseTime = new Date('2024-01-15T12:00:00Z');

      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}` });
        noteIds.push(res.body.note.id);
      }

      // Actualizar todas las notas para que tengan el mismo updatedAt
      await db.execute(
        sql`UPDATE notes SET updated_at = ${baseTime} WHERE user_id = ${userId}`
      );

      // Paginar con límite pequeño
      const allIds: string[] = [];
      let cursor: string | null = null;

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ limit: 2, ...(cursor && { cursor }) })
          .set('Authorization', `Bearer ${accessToken}`);

        expect(res.status).toBe(200);
        
        const pageIds = res.body.items.map((n: any) => n.id);
        allIds.push(...pageIds);
        
        cursor = res.body.nextCursor;
      } while (cursor !== null);

      // Verificar que no hay duplicados
      expect(new Set(allIds).size).toBe(allIds.length);
      
      // Verificar que se obtuvieron todas las notas
      expect(allIds.length).toBe(5);
      
      for (const noteId of noteIds) {
        expect(allIds).toContain(noteId);
      }
    });

    it('debe manejar correctamente el cursor cuando la última nota es fijada', async () => {
      // Crear notas: algunas fijadas, algunas no
      const pinnedNote1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Fijada 1' });
      
      await request(app)
        .patch(`/api/notes/${pinnedNote1.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });

      await new Promise(resolve => setTimeout(resolve, 10));

      const pinnedNote2 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Fijada 2' });
      
      await request(app)
        .patch(`/api/notes/${pinnedNote2.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });

      await new Promise(resolve => setTimeout(resolve, 10));

      // Crear varias notas normales
      for (let i = 0; i < 8; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Normal ${i}` });
        await new Promise(resolve => setTimeout(resolve, 10));
      }

      // Paginar con límite que corta en la transición fijada->normal
      const page1 = await request(app)
        .get('/api/notes?limit=3')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.items).toHaveLength(3);
      
      // Debe tener las 2 fijadas + 1 normal
      const pinnedCount = page1.body.items.filter((n: any) => n.isPinned).length;
      expect(pinnedCount).toBe(2);

      // Obtener siguiente página
      const page2 = await request(app)
        .get('/api/notes')
        .query({ limit: 3, cursor: page1.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      
      // No debe haber duplicados
      const page1Ids = page1.body.items.map((n: any) => n.id);
      const page2Ids = page2.body.items.map((n: any) => n.id);
      
      for (const id of page1Ids) {
        expect(page2Ids).not.toContain(id);
      }
    });

    it('debe retornar null como nextCursor cuando no hay más páginas', async () => {
      // Crear exactamente 10 notas
      for (let i = 0; i < 10; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}` });
      }

      // Pedir exactamente 10 notas
      const res = await request(app)
        .get('/api/notes?limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(10);
      expect(res.body.nextCursor).toBeNull();
    });

    it('debe retornar nextCursor cuando hay exactamente una nota más', async () => {
      // Crear 11 notas
      for (let i = 0; i < 11; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota ${i}` });
      }

      // Pedir 10 notas
      const res = await request(app)
        .get('/api/notes?limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(10);
      expect(res.body.nextCursor).not.toBeNull();

      // La siguiente página debe tener 1 nota
      const page2 = await request(app)
        .get('/api/notes')
        .query({ limit: 10, cursor: res.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      expect(page2.body.items).toHaveLength(1);
      expect(page2.body.nextCursor).toBeNull();
    });
  });

  describe('Cursor inválido', () => {
    beforeEach(async () => {
      // Crear algunas notas para contexto
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Nota 1' });
    });

    it('debe rechazar cursor con formato inválido', async () => {
      const res = await request(app)
        .get('/api/notes?cursor=invalid-cursor')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_CURSOR');
    });

    it('debe rechazar cursor con base64 válido pero contenido inválido', async () => {
      const invalidCursor = Buffer.from('invalid|data', 'utf-8').toString('base64url');
      
      const res = await request(app)
        .get('/api/notes')
        .query({ cursor: invalidCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_CURSOR');
    });

    it('debe rechazar cursor con fecha inválida', async () => {
      const invalidCursor = Buffer.from('1|invalid-date|some-id', 'utf-8').toString('base64url');
      
      const res = await request(app)
        .get('/api/notes')
        .query({ cursor: invalidCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_CURSOR');
    });
  });

  describe('Orden de paginación con filtros', () => {
    beforeEach(async () => {
      // Crear mix de notas activas, archivadas y eliminadas
      const active1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Activa 1', body: 'búsqueda test' });
      
      await new Promise(resolve => setTimeout(resolve, 10));

      const active2 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Activa 2', body: 'búsqueda test' });
      
      await new Promise(resolve => setTimeout(resolve, 10));

      const toArchive = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Para archivar', body: 'búsqueda test' });
      
      await request(app)
        .post(`/api/notes/${toArchive.body.note.id}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ archived: true });
    });

    it('debe paginar solo dentro de la vista seleccionada', async () => {
      // Crear 15 notas activas
      for (let i = 0; i < 15; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Activa extra ${i}` });
      }

      // Obtener todas las notas activas paginadas
      const allIds: string[] = [];
      let cursor: string | null = null;

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ view: 'active', limit: 5, ...(cursor && { cursor }) })
          .set('Authorization', `Bearer ${accessToken}`);

        expect(res.status).toBe(200);
        
        // Todas deben ser activas (no archivadas ni eliminadas)
        for (const note of res.body.items) {
          expect(note).not.toHaveProperty('archivedAt');
          expect(note).not.toHaveProperty('deletedAt');
        }
        
        const pageIds = res.body.items.map((n: any) => n.id);
        allIds.push(...pageIds);
        
        cursor = res.body.nextCursor;
      } while (cursor !== null);

      // Debe haber recolectado las 15 + 2 activas iniciales = 17 activas
      expect(allIds.length).toBe(17);
      expect(new Set(allIds).size).toBe(allIds.length);
    });

    it('debe paginar correctamente con búsqueda de texto', async () => {
      // Crear más notas con el término de búsqueda
      for (let i = 0; i < 12; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ title: `Nota con búsqueda ${i}`, body: 'texto test búsqueda' });
      }

      // Paginar con búsqueda
      const allIds: string[] = [];
      let cursor: string | null = null;

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ q: 'búsqueda', limit: 5, ...(cursor && { cursor }) })
          .set('Authorization', `Bearer ${accessToken}`);

        expect(res.status).toBe(200);
        
        const pageIds = res.body.items.map((n: any) => n.id);
        allIds.push(...pageIds);
        
        cursor = res.body.nextCursor;
      } while (cursor !== null);

      // No debe haber duplicados
      expect(new Set(allIds).size).toBe(allIds.length);
      
      // Debe haber encontrado todas las notas con "búsqueda"
      // (2 activas + 12 nuevas = 14 activas, la archivada no se cuenta en active view)
      expect(allIds.length).toBe(14);
    });
  });
});
