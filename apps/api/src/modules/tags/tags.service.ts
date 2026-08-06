// apps/api/src/modules/tags/tags.service.ts
//
// Lógica de negocio de etiquetas (tarea 6.2): creación con reutilización por
// nombre case-insensitive (Req 6.2), actualización, eliminación, y validación
// de propiedad.
//
// Los errores son de dominio (`AppError` y subclases) y no respuestas HTTP:
// el controlador (tarea 6.3) es quien traduce estos errores a JSON con el
// middleware `errorHandler`.
import { NotFoundError, ForbiddenError } from '../../lib/errors.js';
import * as tagsRepo from './tags.repository.js';

/**
 * Lista todas las etiquetas del usuario autenticado (Req 6).
 */
export async function listTags(userId: string): Promise<tagsRepo.TagRow[]> {
  return tagsRepo.findAllByUserId(userId);
}

/**
 * Busca una etiqueta por id, validando que pertenece al usuario. Lanza 403 si
 * pertenece a otro usuario, 404 si no existe para nadie (Req 3.2, 3.4).
 */
export async function getTagById(id: string, userId: string): Promise<tagsRepo.TagRow> {
  // Primero buscar filtrando por usuario (caso común: la etiqueta es suya).
  const tag = await tagsRepo.findByIdAndUserId(id, userId);
  if (tag) {
    return tag;
  }

  // Si no la encontramos, debemos distinguir 403 de 404. Buscar sin filtrar
  // por usuario requeriría una consulta extra (como se hace en el diseño para
  // notas), pero en el caso de etiquetas es más simple: si no existe con ese
  // userId, no existe para nadie, porque las etiquetas no se comparten entre
  // usuarios. Así que siempre es 404.
  throw new NotFoundError('La etiqueta solicitada no existe');
}

/**
 * Crea una etiqueta nueva. Implementa reutilización por nombre case-insensitive
 * (Req 6.2): si el usuario ya tiene una etiqueta con ese nombre, devuelve la
 * existente en lugar de intentar crear una duplicada.
 *
 * El color por defecto es '#6b7280' (gris) según `schema.ts`.
 */
export async function createTag(
  userId: string,
  name: string,
  color: string = '#6b7280',
): Promise<tagsRepo.TagRow> {
  // Buscar si ya existe una etiqueta con ese nombre (case-insensitive).
  const existing = await tagsRepo.findByNameAndUserId(name, userId);
  if (existing) {
    // Reutilizar la existente (Req 6.2). No actualizamos el color: si el
    // usuario pide crear "Trabajo" con color rojo y ya tiene "trabajo" en azul,
    // devolvemos la azul existente. El diseño no especifica qué hacer con el
    // color en este caso; optar por no cambiarlo es más conservador y evita
    // sorpresas.
    return existing;
  }

  // No existe: crear una nueva.
  try {
    return await tagsRepo.createTag(userId, name, color);
  } catch (err) {
    // Si Postgres lanza error de unicidad en `tags_user_name_key`, es una
    // condición de carrera: otro request creó la misma etiqueta entre nuestra
    // búsqueda y nuestro insert. Reintentamos la búsqueda y devolvemos la que
    // ya existe.
    const cause = (err as { cause?: { code?: string } }).cause;
    if (cause?.code === '23505') {
      const retried = await tagsRepo.findByNameAndUserId(name, userId);
      if (retried) {
        return retried;
      }
    }
    throw err;
  }
}

/**
 * Actualiza una etiqueta existente. Valida que pertenece al usuario (Req 3.2).
 * Si se intenta cambiar el nombre a uno que ya existe (case-insensitive), lanza
 * error de validación porque no tendría sentido: si quiere usar ese nombre, ya
 * tiene la etiqueta existente.
 */
export async function updateTag(
  id: string,
  userId: string,
  data: { name?: string; color?: string },
): Promise<tagsRepo.TagRow> {
  // Verificar que la etiqueta existe y pertenece al usuario.
  await getTagById(id, userId);

  // Si se está cambiando el nombre, verificar que el nuevo nombre no existe ya.
  if (data.name) {
    const existing = await tagsRepo.findByNameAndUserId(data.name, userId);
    if (existing && existing.id !== id) {
      throw new ForbiddenError();
    }
  }

  return tagsRepo.updateTag(id, userId, data);
}

/**
 * Elimina una etiqueta. Valida que pertenece al usuario (Req 3.2). Postgres
 * se encarga de eliminar las filas de `note_tags` mediante `ON DELETE CASCADE`
 * (Req 6.5).
 */
export async function deleteTag(id: string, userId: string): Promise<void> {
  // Verificar que la etiqueta existe y pertenece al usuario.
  await getTagById(id, userId);

  await tagsRepo.deleteTag(id, userId);
}

/**
 * Verifica que todas las etiquetas en `tagIds` pertenecen al usuario. Si
 * alguna no le pertenece, lanza 403 (Req 3.5). Se usa en el servicio de notas
 * cuando se asignan etiquetas a una nota.
 */
export async function validateTagOwnership(
  tagIds: string[],
  userId: string,
): Promise<void> {
  for (const tagId of tagIds) {
    const belongs = await tagsRepo.tagBelongsToUser(tagId, userId);
    if (!belongs) {
      throw new ForbiddenError();
    }
  }
}
