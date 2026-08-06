// apps/api/src/modules/notes/notes.controller.ts
//
// Controladores HTTP del módulo de notas (tarea 5.4): validación Zod y
// respuestas para CRUD, archivado, eliminación y restauración.
//
// Los controladores no llevan lógica de negocio: solo validan entradas con
// Zod (el middleware `validate` ya se encargó), extraen `userId` del token,
// llaman al servicio, y dan forma a la respuesta.
import type { Request, Response } from 'express';
import * as notesService from './notes.service.js';
import { decodeCursor } from '../../lib/cursor.js';

/**
 * GET /notes
 * Lista notas del usuario con filtros y paginación. Requisitos 5.1, 5.2, 7.1,
 * 8.6.
 */
export async function listNotes(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { q, tag, view, cursor, limit } = req.query as {
    q?: string;
    tag?: string;
    view?: 'active' | 'archived' | 'trashed' | 'pinned';
    cursor?: string;
    limit?: string;
  };

  // Decodificar cursor si existe
  const decodedCursor = cursor ? decodeCursor(cursor) : undefined;
  const parsedLimit = limit ? parseInt(limit, 10) : undefined;

  const result = await notesService.listNotes(userId, {
    view,
    searchQuery: q,
    tagId: tag,
    cursor: decodedCursor,
    limit: parsedLimit,
  });

  res.status(200).json(result);
}

/**
 * POST /notes
 * Crea una nota nueva. Requisito 4.1.
 */
export async function createNote(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { title, body, tagIds } = req.body as {
    title?: string;
    body?: string;
    tagIds?: string[];
  };

  const note = await notesService.createNote(userId, { title, body, tagIds });

  res.status(201).json({ note });
}

/**
 * GET /notes/:id
 * Obtiene una nota por id. Requisitos 3.2, 3.4.
 */
export async function getNote(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;

  const note = await notesService.getNote(id, userId);

  res.status(200).json({ note });
}

/**
 * PATCH /notes/:id
 * Actualiza una nota. Requisito 4.2.
 */
export async function updateNote(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;
  const { title, body, isPinned } = req.body as {
    title?: string;
    body?: string;
    isPinned?: boolean;
  };

  const note = await notesService.updateNote(id, userId, { title, body, isPinned });

  res.status(200).json({ note });
}

/**
 * DELETE /notes/:id
 * Elimina una nota (borrado suave). Requisito 8.2.
 */
export async function deleteNote(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;

  await notesService.deleteNote(id, userId);

  res.status(204).send();
}

/**
 * POST /notes/:id/archive
 * Archiva o desarchiva una nota. Requisito 8.1.
 */
export async function setArchived(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;
  const { archived } = req.body as { archived: boolean };

  const note = await notesService.setArchived(id, userId, archived);

  res.status(200).json({ note });
}

/**
 * POST /notes/:id/restore
 * Restaura una nota archivada o eliminada. Requisito 8.3.
 */
export async function restoreNote(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;

  const note = await notesService.restoreNote(id, userId);

  res.status(200).json({ note });
}

/**
 * DELETE /notes/trash
 * Vacía la papelera del usuario. Requisito 8.4.
 */
export async function emptyTrash(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;

  await notesService.emptyTrash(userId);

  res.status(204).send();
}

/**
 * PUT /notes/:id/tags
 * Reemplaza las etiquetas de una nota. Requisito 6.3.
 */
export async function setNoteTags(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;
  const { tagIds } = req.body as { tagIds: string[] };

  const note = await notesService.setNoteTags(id, userId, tagIds);

  res.status(200).json({ note });
}
