// apps/api/src/modules/notes/notes.service.ts
//
// Lógica de negocio del módulo de notas (tarea 5.3): CRUD, archivado,
// eliminación y restauración, con validación de permisos.
//
// Los servicios no conocen HTTP: lanzan errores de dominio (`AppError` y
// subclases) que el controlador traduce a respuestas JSON con el middleware
// `errorHandler`.
import { AppError } from '../../lib/errors.js';
import * as notesRepo from './notes.repository.js';

/**
 * `404 NOT_FOUND` -- la nota no existe para nadie (Requisito 3.4).
 */
export class NoteNotFoundError extends AppError {
  constructor() {
    super('NOT_FOUND', 404, 'La nota solicitada no existe');
    this.name = 'NoteNotFoundError';
  }
}

/**
 * `403 FORBIDDEN` -- la nota existe pero no pertenece al usuario (Requisito
 * 3.2). El mensaje es genérico para no filtrar información sobre el recurso.
 */
export class NoteForbiddenError extends AppError {
  constructor() {
    super('FORBIDDEN', 403, 'No tienes permiso para acceder a este recurso');
    this.name = 'NoteForbiddenError';
  }
}

/**
 * Crea una nota nueva. Requisito 4.1: título y cuerpo vacíos permitidos.
 */
export async function createNote(
  userId: string,
  data: { title?: string; body?: string; tagIds?: string[] },
): Promise<notesRepo.NoteRow> {
  return await notesRepo.createNote(userId, data);
}

/**
 * Obtiene una nota por id, verificando permisos. Requisitos 3.2, 3.4.
 */
export async function getNote(noteId: string, userId: string): Promise<notesRepo.NoteRow> {
  // Verificar propiedad para diferenciar 404 de 403
  const owner = await notesRepo.findByIdWithOwnerCheck(noteId);
  if (!owner) {
    throw new NoteNotFoundError();
  }
  if (owner.userId !== userId) {
    throw new NoteForbiddenError();
  }

  return await notesRepo.findById(noteId, userId);
}

/**
 * Actualiza una nota. Requisito 4.2: autoguardado.
 */
export async function updateNote(
  noteId: string,
  userId: string,
  data: { title?: string; body?: string; isPinned?: boolean },
): Promise<notesRepo.NoteRow> {
  // Verificar propiedad
  await getNote(noteId, userId);

  return await notesRepo.updateNote(noteId, userId, data);
}

/**
 * Archiva o desarchiva una nota. Requisito 8.1.
 */
export async function setArchived(
  noteId: string,
  userId: string,
  archived: boolean,
): Promise<notesRepo.NoteRow> {
  // Verificar propiedad
  await getNote(noteId, userId);

  return await notesRepo.setArchived(noteId, userId, archived);
}

/**
 * Elimina una nota (borrado suave). Requisito 8.2.
 */
export async function deleteNote(noteId: string, userId: string): Promise<void> {
  // Verificar propiedad
  await getNote(noteId, userId);

  await notesRepo.softDelete(noteId, userId);
}

/**
 * Restaura una nota archivada o eliminada. Requisito 8.3.
 */
export async function restoreNote(
  noteId: string,
  userId: string,
): Promise<notesRepo.NoteRow> {
  // Verificar propiedad
  await getNote(noteId, userId);

  return await notesRepo.restore(noteId, userId);
}

/**
 * Vacía la papelera del usuario. Requisito 8.4.
 */
export async function emptyTrash(userId: string): Promise<void> {
  await notesRepo.emptyTrash(userId);
}

/**
 * Reemplaza las etiquetas de una nota. Requisito 6.3.
 */
export async function setNoteTags(
  noteId: string,
  userId: string,
  tagIds: string[],
): Promise<notesRepo.NoteRow> {
  // Verificar propiedad de la nota
  await getNote(noteId, userId);

  // TODO: Verificar que todas las etiquetas pertenecen al usuario (Req 3.5)
  // Se implementará cuando exista el repositorio de tags

  return await notesRepo.setNoteTags(noteId, userId, tagIds);
}

/**
 * Lista notas con filtros y paginación. Requisitos 5.1, 5.2, 7.1, 8.6.
 */
export async function listNotes(
  userId: string,
  options: {
    view?: 'active' | 'archived' | 'trashed' | 'pinned';
    searchQuery?: string;
    tagId?: string;
    cursor?: { isPinned: boolean; updatedAt: Date; id: string };
    limit?: number;
  },
): Promise<{ items: notesRepo.NoteListItem[]; nextCursor: string | null }> {
  return await notesRepo.listNotes({ userId, ...options });
}
