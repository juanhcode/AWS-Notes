// apps/api/src/modules/notes/notes.cumulative-filters.test.ts
//
// Test de integración para validar que los filtros de listado de notas se
// combinan de forma acumulativa (tarea 7.3): q (búsqueda), tag (etiqueta),
// view (estado), cursor (paginación) y limit.
//
// Requisitos cubiertos: 5 (listado), 7 (búsqueda y filtros acumulativos).
import { describe, it, expect, beforeEach, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { db } from '../../db/client.js';
import { users, refreshTokens, notes, tags, noteTags } from '../../db/schema.js';
import { createApp } from '../../app.js';

describe('Notes Cumulative Filters', () => {
  let app: Express;
  let accessToken: string;
  let userId: string;
  let workTagId: string;
  let personalTagId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    // Crear usuario de prueba
    const userRes = await request(app).post('/api/auth/register').send({
      email: 'filters@example.com',
      password: 'password123',
      displayName: 'Filters User',
    });
    accessToken = userRes.body.accessToken;
    userId = userRes.body.user.id;

    // Crear etiquetas
    const workTagRes = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'trabajo', color: '#ff0000' });
    workTagId = workTagRes.body.tag.id;

    const personalTagRes = await request(app)
      .post('/api/tags')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'personal', color: '#00ff00' });
    personalTagId = personalTagRes.body.tag.id;

    // Crear notas con diferentes combinaciones de estado, contenido y etiquetas
    // Nota 1: activa, con "proyecto", etiqueta "trabajo"
    const note1 = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Proyecto importante',
        body: 'Detalles del proyecto de trabajo',
        tagIds: [workTagId],
      });

    // Nota 2: activa, con "proyecto", etiqueta "personal"
    const note2 = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Proyecto personal',
        body: 'Ideas para proyecto personal',
        tagIds: [personalTagId],
      });

    // Nota 3: activa, con "reunión", etiqueta "trabajo"
    const note3 = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Reunión de equipo',
        body: 'Agenda de la reunión',
        tagIds: [workTagId],
      });

    // Nota 4: archivada, con "proyecto", etiqueta "trabajo"
    const note4 = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Proyecto antiguo',
        body: 'Proyecto archivado del trabajo',
        tagIds: [workTagId],
      });
    await request(app)
      .post(`/api/notes/${note4.body.note.id}/archive`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ archived: true });

    // Nota 5: activa, con "compras", sin etiquetas
    await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Lista de compras',
        body: 'Cosas para comprar',
      });

    // Nota 6: eliminada, con "proyecto", etiqueta "trabajo"
    const note6 = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Proyecto cancelado',
        body: 'Este proyecto fue cancelado',
        tagIds: [workTagId],
      });
    await request(app)
      .delete(`/api/notes/${note6.body.note.id}`)
      .set('Authorization', `Bearer ${accessToken}`);
  });

  afterEach(async () => {
    // Limpiar las tablas después de cada test
    await db.delete(noteTags);
    await db.delete(notes);
    await db.delete(tags);
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  it('debe filtrar solo por búsqueda de texto (q)', async () => {
    const res = await request(app)
      .get('/api/notes?q=proyecto')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar las 2 notas activas con "proyecto" (importantes y personal)
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items.every((n: any) => n.title.includes('Proyecto'))).toBe(true);
  });

  it('debe filtrar solo por etiqueta (tag)', async () => {
    const res = await request(app)
      .get(`/api/notes?tag=${workTagId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar las 2 notas activas con etiqueta "trabajo" (proyecto importante y reunión)
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items.every((n: any) => n.tags.some((t: any) => t.id === workTagId))).toBe(
      true,
    );
  });

  it('debe filtrar solo por vista (view)', async () => {
    const res = await request(app)
      .get('/api/notes?view=archived')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar solo la nota archivada
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].title).toBe('Proyecto antiguo');
  });

  it('debe combinar búsqueda y etiqueta acumulativamente (Req 7.4)', async () => {
    const res = await request(app)
      .get(`/api/notes?q=proyecto&tag=${workTagId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar solo la nota que cumple AMBOS criterios:
    // - contiene "proyecto" en título o cuerpo
    // - tiene etiqueta "trabajo"
    // Resultado esperado: solo "Proyecto importante"
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].title).toBe('Proyecto importante');
    expect(res.body.items[0].tags.some((t: any) => t.id === workTagId)).toBe(true);
  });

  it('debe combinar búsqueda, etiqueta y vista acumulativamente', async () => {
    const res = await request(app)
      .get(`/api/notes?q=proyecto&tag=${workTagId}&view=archived`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar solo la nota que cumple TODOS los criterios:
    // - contiene "proyecto"
    // - tiene etiqueta "trabajo"
    // - está archivada
    // Resultado esperado: solo "Proyecto antiguo"
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].title).toBe('Proyecto antiguo');
  });

  it('debe combinar vista y etiqueta acumulativamente', async () => {
    const res = await request(app)
      .get(`/api/notes?view=active&tag=${workTagId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar notas activas con etiqueta "trabajo": 2 notas
    // (Proyecto importante y Reunión de equipo)
    expect(res.body.items).toHaveLength(2);
    expect(
      res.body.items.every((n: any) => n.tags.some((t: any) => t.id === workTagId)),
    ).toBe(true);
  });

  it('debe respetar el límite de paginación con filtros', async () => {
    const res = await request(app)
      .get(`/api/notes?tag=${workTagId}&limit=1`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.nextCursor).toBeDefined(); // Debe haber más páginas
  });

  it('debe paginar con cursor y mantener los filtros', async () => {
    // Primera página con límite de 1
    const res1 = await request(app)
      .get(`/api/notes?tag=${workTagId}&limit=1`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res1.status).toBe(200);
    expect(res1.body.items).toHaveLength(1);
    const firstNoteId = res1.body.items[0].id;

    // Segunda página usando el cursor
    const res2 = await request(app)
      .get('/api/notes')
      .query({ tag: workTagId, limit: 1, cursor: res1.body.nextCursor })
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res2.status).toBe(200);
    expect(res2.body.items).toHaveLength(1);
    const secondNoteId = res2.body.items[0].id;

    // Los ids deben ser diferentes
    expect(firstNoteId).not.toBe(secondNoteId);
    // Ambas notas deben tener la etiqueta de trabajo
    expect(res2.body.items[0].tags.some((t: any) => t.id === workTagId)).toBe(true);
  });

  it('debe devolver array vacío cuando ninguna nota cumple todos los filtros', async () => {
    const res = await request(app)
      .get(`/api/notes?q=proyecto&tag=${personalTagId}&view=archived`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // No hay notas archivadas con "proyecto" y etiqueta "personal"
    expect(res.body.items).toHaveLength(0);
    expect(res.body.nextCursor).toBeNull();
  });

  it('debe excluir notas eliminadas de vistas que no sean trashed', async () => {
    const res = await request(app)
      .get(`/api/notes?q=proyecto`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // No debe incluir "Proyecto cancelado" que está eliminada
    expect(res.body.items.find((n: any) => n.title === 'Proyecto cancelado')).toBeUndefined();
  });

  it('debe incluir notas eliminadas solo en vista trashed con otros filtros', async () => {
    const res = await request(app)
      .get(`/api/notes?view=trashed&q=proyecto`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    // Debe encontrar "Proyecto cancelado" que está eliminada y contiene "proyecto"
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].title).toBe('Proyecto cancelado');
  });
});
