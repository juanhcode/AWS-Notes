// apps/api/src/modules/notes/notes.fulltext-search.test.ts
//
// Tests de integración para búsqueda full-text en español, paginación sin
// duplicados y filtros combinados (tarea 7.5).
//
// Validates: Requirements 5 (paginación), 7 (búsqueda full-text en español)
// Validates: Design Property 3 (Paginación sin pérdidas ni duplicados)
import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens, notes, tags, noteTags } from '../../db/schema.js';
import { createApp } from '../../app.js';
import { sql } from 'drizzle-orm';

describe('Full-Text Search Integration Tests (Spanish)', () => {
  let app: Express;
  let accessToken: string;
  let userId: string;
  let trabajoTagId: string;
  let personalTagId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    // Crear usuario de prueba
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'search@example.com',
      password: 'password123',
      displayName: 'Search User',
    });
    accessToken = userRes.body.accessToken;
    userId = userRes.body.user.id;

    // Crear etiquetas para tests combinados
    const trabajoRes = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'trabajo', color: '#ff0000' });
    trabajoTagId = trabajoRes.body.tag.id;

    const personalRes = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'personal', color: '#00ff00' });
    personalTagId = personalRes.body.tag.id;
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test
    await db.delete(noteTags);
    await db.delete(notes);
    await db.delete(tags);
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('Búsqueda full-text en español (Req 7.1)', () => {
    beforeEach(async () => {
      // Crear notas con texto en español para probar stemming
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Desarrollo de aplicación',
          body: 'Estoy desarrollando una aplicación web con React y TypeScript',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Reunión importante',
          body: 'Reuniones del equipo para discutir el proyecto',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Compras del supermercado',
          body: 'Lista de compras: leche, pan, huevos',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Aplicaciones móviles',
          body: 'Ideas para aplicar en el desarrollo móvil',
        });
    });

    it('debe encontrar notas usando stemming en español (desarrollando -> desarrollo)', async () => {
      // Buscar "desarrollo" debe encontrar "desarrollando" gracias al stemming español
      const res = await request(app)
        .get('/api/notes?q=desarrollo')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
      
      const titles = res.body.items.map((n: any) => n.title);
      expect(titles).toContain('Desarrollo de aplicación');
      expect(titles).toContain('Aplicaciones móviles');
    });

    it('debe encontrar notas usando stemming en español (reuniones -> reunión)', async () => {
      const res = await request(app)
        .get('/api/notes?q=reunión')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
      expect(res.body.items[0].title).toBe('Reunión importante');
    });

    it('debe encontrar notas con plurales/singulares (aplicación/aplicaciones)', async () => {
      const res = await request(app)
        .get('/api/notes?q=aplicación')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
      
      const titles = res.body.items.map((n: any) => n.title);
      expect(titles).toContain('Desarrollo de aplicación');
      expect(titles).toContain('Aplicaciones móviles');
    });

    it('debe buscar en título y cuerpo de la nota', async () => {
      const res = await request(app)
        .get('/api/notes?q=TypeScript')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBe(1);
      expect(res.body.items[0].title).toBe('Desarrollo de aplicación');
    });

    it('debe manejar búsquedas con acentos correctamente', async () => {
      // Buscar con acento debe funcionar
      const res = await request(app)
        .get('/api/notes?q=reunión')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    });

    it('debe retornar array vacío cuando no hay coincidencias', async () => {
      const res = await request(app)
        .get('/api/notes?q=términobuscadoinexistente')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(0);
      expect(res.body.nextCursor).toBeNull();
    });

    it('debe encontrar notas con múltiples palabras', async () => {
      const res = await request(app)
        .get('/api/notes?q=desarrollo aplicación')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Paginación con búsqueda sin duplicados (Req 5.2, Property 3)', () => {
    beforeEach(async () => {
      // Crear 25 notas que contengan la palabra "proyecto"
      for (let i = 0; i < 25; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            title: `Proyecto ${i}`,
            body: `Detalles del proyecto número ${i}`,
          });
        // Pequeña pausa para asegurar timestamps diferentes
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    });

    it('debe paginar búsquedas sin duplicados ni pérdidas', async () => {
      // Recorrer todas las páginas de resultados de búsqueda
      const collectedIds: string[] = [];
      let cursor: string | null = null;
      let page = 0;
      const limit = 7;

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ q: 'proyecto', limit, ...(cursor && { cursor }) })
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
      
      // Verificar que se recolectaron todas las 25 notas
      expect(collectedIds.length).toBe(25);
    });

    it('debe mantener orden consistente al paginar con búsqueda', async () => {
      // Obtener primera página
      const page1 = await request(app)
        .get('/api/notes?q=proyecto&limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.items).toHaveLength(10);

      // Obtener segunda página
      const page2 = await request(app)
        .get('/api/notes')
        .query({ q: 'proyecto', limit: 10, cursor: page1.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      expect(page2.body.items).toHaveLength(10);

      // No debe haber superposición entre páginas
      const page1Ids = page1.body.items.map((n: any) => n.id);
      const page2Ids = page2.body.items.map((n: any) => n.id);
      
      for (const id of page1Ids) {
        expect(page2Ids).not.toContain(id);
      }
    });
  });

  describe('Filtros combinados: texto + etiqueta (Req 7.4)', () => {
    beforeEach(async () => {
      // Crear notas con diferentes combinaciones de texto y etiquetas
      
      // Notas con "análisis" + etiqueta trabajo
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Análisis de requisitos',
          body: 'Documento de análisis del proyecto',
          tagIds: [trabajoTagId],
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Análisis financiero',
          body: 'Reporte de análisis económico',
          tagIds: [trabajoTagId],
        });

      // Nota con "análisis" + etiqueta personal
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Análisis personal',
          body: 'Reflexiones y análisis personales',
          tagIds: [personalTagId],
        });

      // Nota con "análisis" sin etiquetas
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Otro análisis',
          body: 'Análisis sin categoría específica',
        });

      // Nota con etiqueta trabajo pero sin "análisis"
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Reunión de trabajo',
          body: 'Agenda de la reunión semanal',
          tagIds: [trabajoTagId],
        });
    });

    it('debe aplicar búsqueda de texto Y filtro de etiqueta acumulativamente', async () => {
      const res = await request(app)
        .get(`/api/notes?q=análisis&tag=${trabajoTagId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      // Debe encontrar solo las 2 notas que tienen "análisis" Y etiqueta trabajo
      expect(res.body.items).toHaveLength(2);
      
      const titles = res.body.items.map((n: any) => n.title);
      expect(titles).toContain('Análisis de requisitos');
      expect(titles).toContain('Análisis financiero');
      expect(titles).not.toContain('Análisis personal'); // tiene personal, no trabajo
      expect(titles).not.toContain('Reunión de trabajo'); // no tiene "análisis"
    });

    it('debe combinar texto + etiqueta + vista', async () => {
      // Archivar una de las notas con análisis + trabajo
      const notesToArchive = await request(app)
        .get(`/api/notes?q=análisis&tag=${trabajoTagId}`)
        .set('Authorization', `Bearer ${accessToken}`);
      
      const noteToArchiveId = notesToArchive.body.items[0].id;
      
      await request(app)
        .post(`/api/notes/${noteToArchiveId}/archive`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ archived: true });

      // Buscar en activas
      const activeRes = await request(app)
        .get(`/api/notes?q=análisis&tag=${trabajoTagId}&view=active`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(activeRes.status).toBe(200);
      expect(activeRes.body.items).toHaveLength(1); // Solo 1 activa ahora

      // Buscar en archivadas
      const archivedRes = await request(app)
        .get(`/api/notes?q=análisis&tag=${trabajoTagId}&view=archived`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(archivedRes.status).toBe(200);
      expect(archivedRes.body.items).toHaveLength(1); // La que archivamos
      expect(archivedRes.body.items[0].id).toBe(noteToArchiveId);
    });

    it('debe paginar resultados con filtros combinados', async () => {
      // Crear más notas para forzar paginación
      for (let i = 0; i < 15; i++) {
        await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            title: `Análisis adicional ${i}`,
            body: 'Más análisis para paginación',
            tagIds: [trabajoTagId],
          });
        await new Promise(resolve => setTimeout(resolve, 5));
      }

      // Recolectar todas las páginas
      const allIds: string[] = [];
      let cursor: string | null = null;

      do {
        const res = await request(app)
          .get('/api/notes')
          .query({ q: 'análisis', tag: trabajoTagId, limit: 5, ...(cursor && { cursor }) })
          .set('Authorization', `Bearer ${accessToken}`);

        expect(res.status).toBe(200);
        
        const pageIds = res.body.items.map((n: any) => n.id);
        allIds.push(...pageIds);
        
        // Todas las notas deben tener la etiqueta trabajo
        for (const note of res.body.items) {
          expect(note.tags.some((t: any) => t.id === trabajoTagId)).toBe(true);
        }
        
        cursor = res.body.nextCursor;
      } while (cursor !== null);

      // No debe haber duplicados
      expect(new Set(allIds).size).toBe(allIds.length);
      
      // Debe haber encontrado 17 notas (2 originales + 15 nuevas)
      expect(allIds.length).toBe(17);
    });
  });

  describe('Notas modificadas durante paginación (Property 3)', () => {
    let noteIds: string[];

    beforeEach(async () => {
      noteIds = [];
      // Crear 20 notas con "documento"
      for (let i = 0; i < 20; i++) {
        const res = await request(app)
          .post('/api/notes')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            title: `Documento ${i}`,
            body: 'Contenido del documento',
          });
        noteIds.push(res.body.note.id);
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    });

    it('debe manejar modificaciones de notas durante paginación sin duplicados', async () => {
      // Obtener primera página
      const page1 = await request(app)
        .get('/api/notes?q=documento&limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.items).toHaveLength(10);
      const page1Ids = page1.body.items.map((n: any) => n.id);

      // Modificar una nota que ya apareció en la primera página
      const modifiedNoteId = page1Ids[0];
      await request(app)
        .patch(`/api/notes/${modifiedNoteId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ title: 'Documento modificado durante paginación' });

      // Obtener segunda página con el cursor de la primera
      const page2 = await request(app)
        .get('/api/notes')
        .query({ q: 'documento', limit: 10, cursor: page1.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      expect(page2.body.items).toHaveLength(10);
      const page2Ids = page2.body.items.map((n: any) => n.id);

      // La nota modificada NO debe aparecer en la segunda página
      // (puede no aparecer, pero no debe duplicarse)
      expect(page2Ids).not.toContain(modifiedNoteId);

      // No debe haber ningún duplicado entre páginas
      for (const id of page1Ids) {
        expect(page2Ids).not.toContain(id);
      }
    });

    it('debe manejar nota eliminada durante paginación', async () => {
      // Obtener primera página
      const page1 = await request(app)
        .get('/api/notes?q=documento&limit=10')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page1.status).toBe(200);
      const page1Ids = page1.body.items.map((n: any) => n.id);

      // Eliminar una nota de las que aún no aparecieron
      const noteToDelete = noteIds.find(id => !page1Ids.includes(id));
      if (noteToDelete) {
        await request(app)
          .delete(`/api/notes/${noteToDelete}`)
          .set('Authorization', `Bearer ${accessToken}`);
      }

      // Obtener segunda página
      const page2 = await request(app)
        .get('/api/notes')
        .query({ q: 'documento', limit: 10, cursor: page1.body.nextCursor })
        .set('Authorization', `Bearer ${accessToken}`);

      expect(page2.status).toBe(200);
      
      // La nota eliminada no debe aparecer (se filtró por deletedAt IS NULL)
      const page2Ids = page2.body.items.map((n: any) => n.id);
      expect(page2Ids).not.toContain(noteToDelete);

      // No debe haber duplicados con la primera página
      for (const id of page1Ids) {
        expect(page2Ids).not.toContain(id);
      }
    });
  });

  describe('Orden por relevancia con ts_rank (Req 7.2)', () => {
    beforeEach(async () => {
      // Crear notas con diferentes niveles de relevancia
      
      // Alta relevancia: término en título y cuerpo múltiples veces
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Optimización de rendimiento',
          body: 'Guía de optimización para mejorar el rendimiento. La optimización es clave para el rendimiento óptimo.',
        });

      // Relevancia media: término solo en el cuerpo
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Guía técnica',
          body: 'Documentación sobre optimización de recursos',
        });

      // Baja relevancia: término aparece una vez
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Notas varias',
          body: 'Algunas ideas sobre optimización',
        });

      // Sin término buscado
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Otra cosa',
          body: 'Contenido completamente diferente',
        });
    });

    it('debe ordenar resultados por relevancia (ts_rank)', async () => {
      const res = await request(app)
        .get('/api/notes?q=optimización')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3);
      
      // La nota con "optimización" en título y múltiples veces en cuerpo
      // debe aparecer primero
      expect(res.body.items[0].title).toBe('Optimización de rendimiento');
      
      // No debe incluir la nota sin el término
      const titles = res.body.items.map((n: any) => n.title);
      expect(titles).not.toContain('Otra cosa');
    });

    it('debe priorizar coincidencias en título sobre cuerpo', async () => {
      // Crear dos notas: una con el término en el título, otra solo en el cuerpo
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Seguridad informática',
          body: 'Contenido general sobre tecnología',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Guía general',
          body: 'Documento extenso sobre seguridad y protección de datos',
        });

      const res = await request(app)
        .get('/api/notes?q=seguridad')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
      
      // La nota con "seguridad" en el título debe tener mayor relevancia
      expect(res.body.items[0].title).toBe('Seguridad informática');
    });
  });

  describe('Búsqueda con notas fijadas', () => {
    beforeEach(async () => {
      // Crear notas normales y fijadas con el término de búsqueda
      const normal1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Estrategia normal 1',
          body: 'Contenido sobre estrategia',
        });

      await new Promise(resolve => setTimeout(resolve, 10));

      const pinned1 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Estrategia importante',
          body: 'Estrategia clave del proyecto',
        });

      await request(app)
        .patch(`/api/notes/${pinned1.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });

      await new Promise(resolve => setTimeout(resolve, 10));

      const normal2 = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Estrategia normal 2',
          body: 'Más contenido sobre estrategia',
        });

      // Crear nota fijada sin el término de búsqueda
      const pinnedNoMatch = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Nota fijada diferente',
          body: 'Contenido sin el término buscado',
        });

      await request(app)
        .patch(`/api/notes/${pinnedNoMatch.body.note.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ isPinned: true });
    });

    it('debe mostrar notas fijadas primero en resultados de búsqueda (Req 5.3)', async () => {
      const res = await request(app)
        .get('/api/notes?q=estrategia')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(3); // 1 fijada + 2 normales con "estrategia"
      
      // La primera debe ser la fijada
      expect(res.body.items[0].title).toBe('Estrategia importante');
      expect(res.body.items[0].isPinned).toBe(true);
      
      // Las siguientes son normales ordenadas por fecha
      expect(res.body.items[1].isPinned).toBe(false);
      expect(res.body.items[2].isPinned).toBe(false);
    });

    it('debe excluir notas fijadas que no coinciden con la búsqueda', async () => {
      const res = await request(app)
        .get('/api/notes?q=estrategia')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      
      // No debe incluir "Nota fijada diferente" aunque esté fijada
      const titles = res.body.items.map((n: any) => n.title);
      expect(titles).not.toContain('Nota fijada diferente');
    });
  });

  describe('Casos especiales de búsqueda', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Nota con caracteres especiales',
          body: 'Contenido: búsqueda, análisis & desarrollo',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Números y fechas',
          body: 'Reunión el 2024-01-15 a las 10:30',
        });
    });

    it('debe manejar búsquedas con caracteres especiales', async () => {
      const res = await request(app)
        .get('/api/notes?q=búsqueda')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThanOrEqual(1);
    });

    it('debe manejar búsqueda de string vacío', async () => {
      // Búsqueda vacía debe retornar todas las notas activas
      const res = await request(app)
        .get('/api/notes?q=')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      // Debe comportarse como listado sin filtro de búsqueda
      expect(res.body.items.length).toBeGreaterThanOrEqual(2);
    });

    it('debe manejar búsqueda con solo espacios', async () => {
      const res = await request(app)
        .get('/api/notes?q=   ')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      // Espacios solos no deberían causar error
    });
  });

  describe('Aislamiento de búsqueda por usuario (Req 3.1)', () => {
    let otherAccessToken: string;
    let otherUserId: string;

    beforeEach(async () => {
      // Crear segundo usuario
      const otherRes = await request(app).post('/api/auth/register').send({
        email: 'other@example.com',
        password: 'password123',
      });
      otherAccessToken = otherRes.body.accessToken;
      otherUserId = otherRes.body.user.id;

      // Crear notas para ambos usuarios con el mismo término
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          title: 'Confidencial usuario 1',
          body: 'Información confidencial del primer usuario',
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({
          title: 'Confidencial usuario 2',
          body: 'Información confidencial del segundo usuario',
        });
    });

    it('debe buscar solo en notas del usuario autenticado', async () => {
      // Usuario 1 busca
      const res1 = await request(app)
        .get('/api/notes?q=confidencial')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res1.status).toBe(200);
      expect(res1.body.items).toHaveLength(1);
      expect(res1.body.items[0].title).toBe('Confidencial usuario 1');

      // Usuario 2 busca
      const res2 = await request(app)
        .get('/api/notes?q=confidencial')
        .set('Authorization', `Bearer ${otherAccessToken}`);

      expect(res2.status).toBe(200);
      expect(res2.body.items).toHaveLength(1);
      expect(res2.body.items[0].title).toBe('Confidencial usuario 2');
    });
  });
});
