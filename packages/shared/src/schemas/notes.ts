// packages/shared/src/schemas/notes.ts
//
// Esquemas Zod del módulo de notas compartidos entre backend y frontend
// (tarea 5.6). El backend los usa en `middleware/validate.ts` para validar
// entradas; el frontend puede usarlos para validación local antes de enviar
// la petición.
import { z } from 'zod';

/**
 * Esquema de creación de nota. Requisito 4.1: título y cuerpo vacíos
 * permitidos.
 */
export const createNoteSchema = z.object({
  title: z.string().optional(),
  body: z.string().optional(),
  tagIds: z.array(z.string().uuid('El id de etiqueta debe ser un UUID válido')).optional(),
});

export type CreateNoteInput = z.infer<typeof createNoteSchema>;

/**
 * Esquema de actualización de nota. Requisito 4.2: autoguardado.
 */
export const updateNoteSchema = z.object({
  title: z.string().optional(),
  body: z.string().optional(),
  isPinned: z.boolean().optional(),
});

export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;

/**
 * Esquema de archivado de nota. Requisito 8.1.
 */
export const setArchivedSchema = z.object({
  archived: z.boolean(),
});

export type SetArchivedInput = z.infer<typeof setArchivedSchema>;

/**
 * Esquema de asignación de etiquetas. Requisito 6.3.
 */
export const setNoteTagsSchema = z.object({
  tagIds: z.array(z.string().uuid('El id de etiqueta debe ser un UUID válido')),
});

export type SetNoteTagsInput = z.infer<typeof setNoteTagsSchema>;

/**
 * Esquema de listado de notas con filtros y paginación. Requisitos 5.1, 5.2,
 * 7.1, 8.6.
 */
export const listNotesSchema = z.object({
  q: z.string().optional(),
  tag: z.string().uuid('El id de etiqueta debe ser un UUID válido').optional(),
  view: z.enum(['active', 'archived', 'trashed', 'pinned']).optional(),
  cursor: z.string().optional(),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : undefined))
    .refine((val) => val === undefined || (val > 0 && val <= 100), {
      message: 'El límite debe estar entre 1 y 100',
    }),
});

export type ListNotesInput = z.infer<typeof listNotesSchema>;
