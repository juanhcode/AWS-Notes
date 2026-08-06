// apps/api/src/modules/tags/tags.repository.ts
//
// Operaciones sobre la tabla `tags` (tarea 6.1). Toda la lógica de acceso a
// datos de etiquetas vive aquí; los servicios no tocan Drizzle directamente.
//
// DECISIÓN ESTRUCTURAL: igual que con las notas, todas las consultas de este
// repositorio filtran por `user_id`. Ninguna firma permite obtener etiquetas
// sin indicar el propietario, de modo que olvidarlo sea un error de compilación
// y no un agujero de seguridad (Requisito 3.1).
import { eq, and, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { tags } from '../../db/schema.js';

/**
 * Forma de una etiqueta tal como la devuelve la base de datos. No incluye
 * el userId en el tipo de retorno público porque el servicio ya conoce el
 * propietario (es el usuario autenticado).
 */
export type TagRow = {
  id: string;
  name: string;
  color: string;
  createdAt: Date;
};

/**
 * Lista todas las etiquetas de un usuario, ordenadas por fecha de creación
 * ascendente (las más antiguas primero, que suele ser el orden de uso más
 * natural para una lista de etiquetas).
 */
export async function findAllByUserId(userId: string): Promise<TagRow[]> {
  const rows = await db.query.tags.findMany({
    where: eq(tags.userId, userId),
    orderBy: (tags, { asc }) => [asc(tags.createdAt)],
    columns: {
      id: true,
      name: true,
      color: true,
      createdAt: true,
    },
  });
  return rows;
}

/**
 * Busca una etiqueta por id, asegurándose de que pertenece al usuario. Si no
 * existe o pertenece a otro usuario, devuelve `null`. El servicio (tarea 6.2)
 * es quien decide si lanzar 403 o 404 según la política de "Cómo se distingue
 * 403 de 404" del diseño.
 */
export async function findByIdAndUserId(
  id: string,
  userId: string,
): Promise<TagRow | null> {
  const row = await db.query.tags.findFirst({
    where: and(eq(tags.id, id), eq(tags.userId, userId)),
    columns: {
      id: true,
      name: true,
      color: true,
      createdAt: true,
    },
  });
  return row ?? null;
}

/**
 * Busca una etiqueta por nombre (case-insensitive) y usuario. Esto sostiene
 * la reutilización por nombre del Requisito 6.2: si el usuario intenta crear
 * una etiqueta con un nombre que ya tiene, el servicio reutilizará la
 * existente en lugar de duplicarla.
 *
 * La búsqueda case-insensitive se apoya en el índice único
 * `tags_user_name_key` sobre `(user_id, lower(name))` definido en `schema.ts`.
 */
export async function findByNameAndUserId(
  name: string,
  userId: string,
): Promise<TagRow | null> {
  const row = await db.query.tags.findFirst({
    where: and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${name})`),
    columns: {
      id: true,
      name: true,
      color: true,
      createdAt: true,
    },
  });
  return row ?? null;
}

/**
 * Crea una etiqueta nueva. Si el nombre ya existe para ese usuario, Postgres
 * lanzará un error de unicidad en el índice `tags_user_name_key`; el servicio
 * (tarea 6.2) detectará esto y reutilizará la existente (Req 6.2).
 */
export async function createTag(
  userId: string,
  name: string,
  color: string,
): Promise<TagRow> {
  const [tag] = await db
    .insert(tags)
    .values({ userId, name, color })
    .returning({
      id: tags.id,
      name: tags.name,
      color: tags.color,
      createdAt: tags.createdAt,
    });
  return tag;
}

/**
 * Actualiza una etiqueta existente. Solo actualiza los campos proporcionados
 * (name y/o color). Devuelve la etiqueta actualizada. El servicio debe
 * verificar primero que la etiqueta pertenece al usuario (tarea 6.2).
 */
export async function updateTag(
  id: string,
  userId: string,
  data: { name?: string; color?: string },
): Promise<TagRow> {
  const [tag] = await db
    .update(tags)
    .set(data)
    .where(and(eq(tags.id, id), eq(tags.userId, userId)))
    .returning({
      id: tags.id,
      name: tags.name,
      color: tags.color,
      createdAt: tags.createdAt,
    });
  return tag;
}

/**
 * Elimina una etiqueta. Postgres se encarga de eliminar las filas de
 * `note_tags` mediante `ON DELETE CASCADE` definido en `schema.ts` (Req 6.5:
 * eliminar una etiqueta la quita de todas sus notas sin eliminar las notas).
 */
export async function deleteTag(id: string, userId: string): Promise<void> {
  await db.delete(tags).where(and(eq(tags.id, id), eq(tags.userId, userId)));
}

/**
 * Verifica que una etiqueta pertenece a un usuario. Devuelve `true` si existe
 * y le pertenece, `false` en caso contrario. Se usa en el servicio de notas
 * cuando se asignan etiquetas a una nota (Req 3.5: no se puede asignar una
 * etiqueta que no le pertenece al usuario).
 */
export async function tagBelongsToUser(id: string, userId: string): Promise<boolean> {
  const row = await db.query.tags.findFirst({
    where: and(eq(tags.id, id), eq(tags.userId, userId)),
    columns: { id: true },
  });
  return row !== undefined;
}
