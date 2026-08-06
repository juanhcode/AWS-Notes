// apps/api/src/modules/tags/tags.routes.ts
//
// Rutas de etiquetas (tarea 6.4): GET, POST, PATCH y DELETE /tags, todas
// protegidas con `requireAuth` porque solo usuarios autenticados pueden
// acceder a sus etiquetas (Req 3.1).
//
// No se aplica rate limit a estas rutas: las operaciones CRUD sobre etiquetas
// no son vectores de ataque de fuerza bruta como las rutas de autenticación.
// El diseño solo especifica rate limit para register, login y refresh (Req 1.5).
import { Router, type IRouter } from 'express';
import { createTagSchema, updateTagSchema } from '@notas/shared';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import * as tagsController from './tags.controller.js';

const router: IRouter = Router();

// Todas las rutas de etiquetas requieren autenticación.
router.use(requireAuth);

/**
 * GET /tags
 * Lista todas las etiquetas del usuario autenticado (Req 6). Responde con
 * `{items: TagRow[]}` ordenadas por fecha de creación ascendente.
 */
router.get('/', tagsController.listTags);

/**
 * POST /tags
 * Crea una etiqueta nueva. Valida con `createTagSchema` (nombre obligatorio,
 * color opcional con formato hexadecimal). Implementa reutilización por
 * nombre case-insensitive (Req 6.2): si el usuario ya tiene una etiqueta con
 * ese nombre, devuelve la existente en lugar de crear una duplicada.
 *
 * Responde 201 con `{tag: TagRow}`.
 */
router.post('/', validate(createTagSchema), tagsController.createTag);

/**
 * GET /tags/:id
 * Obtiene una etiqueta por id, validando que pertenece al usuario (Req 3.2,
 * 3.4). Responde 403 si pertenece a otro usuario, 404 si no existe.
 */
router.get('/:id', tagsController.getTag);

/**
 * PATCH /tags/:id
 * Actualiza una etiqueta existente. Valida con `updateTagSchema` (al menos
 * uno de name o color debe estar presente). Valida que la etiqueta pertenece
 * al usuario (Req 3.2).
 *
 * Responde 200 con `{tag: TagRow}`.
 */
router.patch('/:id', validate(updateTagSchema), tagsController.updateTag);

/**
 * DELETE /tags/:id
 * Elimina una etiqueta. Valida que pertenece al usuario (Req 3.2). Postgres
 * se encarga de eliminar las filas de `note_tags` mediante `ON DELETE CASCADE`
 * (Req 6.5: eliminar una etiqueta la quita de todas sus notas sin eliminar
 * las notas).
 *
 * Responde 204 sin cuerpo.
 */
router.delete('/:id', tagsController.deleteTag);

export default router;
