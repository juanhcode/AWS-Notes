// apps/api/src/modules/tags/tags.controller.ts
//
// Controladores HTTP de etiquetas (tarea 6.3): validación Zod y respuestas
// para listar, crear, actualizar y eliminar etiquetas.
//
// Los controladores no llevan lógica de negocio: solo validan entradas con
// Zod, extraen el userId del token (inyectado por `requireAuth`), llaman al
// servicio, y dan forma a la respuesta. Express 5 propaga errores de promesas
// rechazadas al `errorHandler` sin necesidad de `asyncHandler`.
import type { Request, Response } from 'express';
import type { CreateTagInput, UpdateTagInput } from '@notes/shared';
import * as tagsService from './tags.service.js';

/**
 * GET /tags
 * Lista todas las etiquetas del usuario autenticado (Req 6).
 */
export async function listTags(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const tags = await tagsService.listTags(userId);

  res.status(200).json({ items: tags });
}

/**
 * GET /tags/:id
 * Obtiene una etiqueta por id, validando que pertenece al usuario (Req 3.2,
 * 3.4). Lanza 403 si pertenece a otro usuario, 404 si no existe.
 */
export async function getTag(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;

  const tag = await tagsService.getTagById(id, userId);

  res.status(200).json({ tag });
}

/**
 * POST /tags
 * Crea una etiqueta nueva. Implementa reutilización por nombre case-insensitive
 * (Req 6.2): si el usuario ya tiene una etiqueta con ese nombre, devuelve la
 * existente en lugar de crear una duplicada.
 */
export async function createTag(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  // La validación Zod ya ocurrió en el middleware `validate` montado en la
  // ruta (tarea 6.4), así que `req.body` es de tipo `CreateTagInput` seguro.
  const { name, color } = req.body as CreateTagInput;

  const tag = await tagsService.createTag(userId, name, color);

  res.status(201).json({ tag });
}

/**
 * PATCH /tags/:id
 * Actualiza una etiqueta existente. Valida que pertenece al usuario (Req 3.2).
 */
export async function updateTag(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;
  const { name, color } = req.body as UpdateTagInput;

  const tag = await tagsService.updateTag(id, userId, { name, color });

  res.status(200).json({ tag });
}

/**
 * DELETE /tags/:id
 * Elimina una etiqueta. Valida que pertenece al usuario (Req 3.2). Postgres
 * se encarga de eliminar las filas de `note_tags` mediante `ON DELETE CASCADE`
 * (Req 6.5).
 */
export async function deleteTag(req: Request, res: Response): Promise<void> {
  const userId = req.userId!;
  const { id } = req.params;

  await tagsService.deleteTag(id, userId);

  res.status(204).send();
}
