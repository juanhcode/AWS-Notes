// apps/api/src/modules/notes/notes.routes.ts
//
// Rutas del módulo de notas (tarea 5.5): todas protegidas con `requireAuth`.
// El orden de declaración importa: DELETE /notes/trash debe ir antes que
// DELETE /notes/:id para evitar que Express interprete "trash" como un :id.
import { Router, type IRouter } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import * as notesController from './notes.controller.js';
import {
  createNoteSchema,
  updateNoteSchema,
  setArchivedSchema,
  setNoteTagsSchema,
  listNotesSchema,
} from '@notas/shared';

const router: IRouter = Router();

/**
 * GET /notes
 * Lista notas del usuario con filtros y paginación. Requisitos 5.1, 5.2, 7.1,
 * 8.6.
 */
router.get(
  '/',
  requireAuth,
  validate(listNotesSchema, 'query'),
  notesController.listNotes,
);

/**
 * POST /notes
 * Crea una nota nueva. Requisito 4.1.
 */
router.post(
  '/',
  requireAuth,
  validate(createNoteSchema),
  notesController.createNote,
);

/**
 * DELETE /notes/trash
 * Vacía la papelera del usuario. Requisito 8.4.
 * IMPORTANTE: debe ir antes que DELETE /notes/:id para evitar que Express
 * interprete "trash" como un :id.
 */
router.delete('/trash', requireAuth, notesController.emptyTrash);

/**
 * GET /notes/:id
 * Obtiene una nota por id. Requisitos 3.2, 3.4.
 */
router.get('/:id', requireAuth, notesController.getNote);

/**
 * PATCH /notes/:id
 * Actualiza una nota. Requisito 4.2.
 */
router.patch(
  '/:id',
  requireAuth,
  validate(updateNoteSchema),
  notesController.updateNote,
);

/**
 * DELETE /notes/:id
 * Elimina una nota (borrado suave). Requisito 8.2.
 */
router.delete('/:id', requireAuth, notesController.deleteNote);

/**
 * POST /notes/:id/archive
 * Archiva o desarchiva una nota. Requisito 8.1.
 */
router.post(
  '/:id/archive',
  requireAuth,
  validate(setArchivedSchema),
  notesController.setArchived,
);

/**
 * POST /notes/:id/restore
 * Restaura una nota archivada o eliminada. Requisito 8.3.
 */
router.post('/:id/restore', requireAuth, notesController.restoreNote);

/**
 * PUT /notes/:id/tags
 * Reemplaza las etiquetas de una nota. Requisito 6.3.
 */
router.put(
  '/:id/tags',
  requireAuth,
  validate(setNoteTagsSchema),
  notesController.setNoteTags,
);

export default router;
