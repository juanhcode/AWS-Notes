// apps/api/src/modules/notes/notes.repository.ts
//
// Operaciones CRUD sobre la tabla `notes` (tarea 5.1). Toda función lleva
// `userId` en la firma para cumplir con el Requisito 3.1: el filtro por
// propietario vive en el repositorio, no en los controladores.
//
// La excepción es `findByIdWithOwnerCheck`, usada solo para diferenciar 404
// (no existe) de 403 (no es tuya) según Requisitos 3.2 y 3.4.
import { eq, and, isNull, desc, lt, sql, not } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { notes, tags, noteTags } from '../../db/schema.js';

/**
 * Forma de una nota completa con sus etiquetas populadas.
 */
export type NoteRow = {
  id: string;
  userId: string;
  title: string;
  body: string;
  isPinned: boolean;
  archivedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  tags: Array<{ id: string; name: string; color: string }>;
};

/**
 * Forma de una nota en el listado (sin cuerpo completo).
 */
export type NoteListItem = {
  id: string;
  title: string;
  excerpt: string;
  isPinned: boolean;
  tags: Array<{ id: string; name: string; color: string }>;
  updatedAt: Date;
};

/**
 * Opciones de listado de notas con paginación por cursor.
 */
export type ListNotesOptions = {
  userId: string;
  view?: 'active' | 'archived' | 'trashed' | 'pinned';
  searchQuery?: string;
  tagId?: string;
  cursor?: { isPinned: boolean; updatedAt: Date; id: string };
  limit?: number;
};

/**
 * Crea una nota nueva. Requisito 4.1: título y cuerpo vacíos permitidos.
 */
export async function createNote(
  userId: string,
  data: { title?: string; body?: string; tagIds?: string[] },
): Promise<NoteRow> {
  const [note] = await db
    .insert(notes)
    .values({
      userId,
      title: data.title ?? '',
      body: data.body ?? '',
    })
    .returning();

  // Asociar etiquetas si se proporcionaron
  if (data.tagIds && data.tagIds.length > 0) {
    await db.insert(noteTags).values(
      data.tagIds.map((tagId) => ({
        noteId: note.id,
        tagId,
      })),
    );
  }

  return await findById(note.id, userId);
}

/**
 * Busca una nota por id, filtrando por userId. Devuelve null si no existe o
 * no pertenece al usuario.
 */
export async function findById(noteId: string, userId: string): Promise<NoteRow> {
  const note = await db.query.notes.findFirst({
    where: and(eq(notes.id, noteId), eq(notes.userId, userId)),
    with: {
      noteTags: {
        with: {
          tag: true,
        },
      },
    },
  });

  if (!note) {
    throw new Error('Note not found');
  }

  return {
    id: note.id,
    userId: note.userId,
    title: note.title,
    body: note.body,
    isPinned: note.isPinned,
    archivedAt: note.archivedAt,
    deletedAt: note.deletedAt,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    tags: note.noteTags?.map((nt: any) => ({
      id: nt.tag.id,
      name: nt.tag.name,
      color: nt.tag.color,
    })) || [],
  };
}

/**
 * Busca una nota por id SIN filtrar por userId. Se usa únicamente para
 * diferenciar 404 (no existe) de 403 (no es tuya) según Requisitos 3.2 y 3.4.
 */
export async function findByIdWithOwnerCheck(
  noteId: string,
): Promise<{ userId: string } | null> {
  const note = await db.query.notes.findFirst({
    where: eq(notes.id, noteId),
    columns: { userId: true },
  });
  return note ?? null;
}

/**
 * Actualiza una nota. Solo se actualizan los campos proporcionados.
 * Requisito 4.2: autoguardado de cambios.
 */
export async function updateNote(
  noteId: string,
  userId: string,
  data: { title?: string; body?: string; isPinned?: boolean },
): Promise<NoteRow> {
  await db
    .update(notes)
    .set(data)
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));

  return await findById(noteId, userId);
}

/**
 * Marca una nota como archivada o la desarchiva. Requisito 8.1.
 */
export async function setArchived(
  noteId: string,
  userId: string,
  archived: boolean,
): Promise<NoteRow> {
  await db
    .update(notes)
    .set({ archivedAt: archived ? new Date() : null })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));

  return await findById(noteId, userId);
}

/**
 * Marca una nota como eliminada (borrado suave). Requisito 8.2.
 * Limpia archived_at al eliminar para mantener exclusividad de estado.
 */
export async function softDelete(noteId: string, userId: string): Promise<void> {
  await db
    .update(notes)
    .set({ deletedAt: new Date(), archivedAt: null })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));
}

/**
 * Restaura una nota archivada o eliminada al listado principal. Requisito 8.3.
 */
export async function restore(noteId: string, userId: string): Promise<NoteRow> {
  await db
    .update(notes)
    .set({ archivedAt: null, deletedAt: null })
    .where(and(eq(notes.id, noteId), eq(notes.userId, userId)));

  return await findById(noteId, userId);
}

/**
 * Borra de forma definitiva todas las notas en la papelera del usuario.
 * Requisito 8.4: vaciar papelera.
 */
export async function emptyTrash(userId: string): Promise<void> {
  await db
    .delete(notes)
    .where(and(eq(notes.userId, userId), sql`${notes.deletedAt} IS NOT NULL`));
}

/**
 * Purga notas que llevan más de 30 días en la papelera.
 * Requisito 8.5: purga automática de notas antiguas en papelera.
 */
export async function purgeOldTrash(userId: string): Promise<number> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  
  const result = await db
    .delete(notes)
    .where(
      and(
        eq(notes.userId, userId),
        sql`${notes.deletedAt} IS NOT NULL`,
        lt(notes.deletedAt, thirtyDaysAgo)
      )
    )
    .returning({ id: notes.id });

  return result.length;
}

/**
 * Reemplaza el conjunto completo de etiquetas de una nota. Requisito 6.3.
 */
export async function setNoteTags(
  noteId: string,
  userId: string,
  tagIds: string[],
): Promise<NoteRow> {
  // Verificar que la nota pertenece al usuario
  await findById(noteId, userId);

  // Eliminar etiquetas actuales
  await db.delete(noteTags).where(eq(noteTags.noteId, noteId));

  // Insertar nuevas etiquetas
  if (tagIds.length > 0) {
    await db.insert(noteTags).values(
      tagIds.map((tagId) => ({
        noteId,
        tagId,
      })),
    );
  }

  return await findById(noteId, userId);
}

/**
 * Lista notas del usuario con filtros y paginación por cursor. Requisitos 5.1,
 * 5.2, 5.3, 7.1, 8.6.
 */
export async function listNotes(
  options: ListNotesOptions,
): Promise<{ items: NoteListItem[]; nextCursor: string | null }> {
  const { userId, view = 'active', searchQuery, tagId, cursor, limit = 20 } = options;

  // Construir condiciones de filtrado
  const conditions = [eq(notes.userId, userId)];

  // Filtro por vista (Requisito 8.6: excluir archivadas y eliminadas por defecto)
  if (view === 'active') {
    conditions.push(isNull(notes.archivedAt), isNull(notes.deletedAt));
  } else if (view === 'archived') {
    conditions.push(not(isNull(notes.archivedAt)), isNull(notes.deletedAt));
  } else if (view === 'trashed') {
    conditions.push(not(isNull(notes.deletedAt)));
  } else if (view === 'pinned') {
    conditions.push(eq(notes.isPinned, true), isNull(notes.archivedAt), isNull(notes.deletedAt));
  }

  // Paginación por cursor (Requisito 5.2)
  // Con búsqueda: ordenar por (relevancia DESC, isPinned DESC, id DESC)
  // Sin búsqueda: ordenar por (isPinned DESC, updatedAt DESC, id DESC)
  if (cursor && searchQuery) {
    // Con búsqueda, el cursor debe comparar relevancia primero
    // Pero como la relevancia no está en el cursor, usamos (isPinned, id) para mantener consistencia
    conditions.push(
      sql`(${notes.isPinned}, ${notes.id}) < (${cursor.isPinned}, ${cursor.id})`,
    );
  } else if (cursor) {
    // Sin búsqueda, usamos (isPinned, updatedAt, id)
    conditions.push(
      sql`(${notes.isPinned}, ${notes.updatedAt}, ${notes.id}) < (${cursor.isPinned}, ${cursor.updatedAt}, ${cursor.id})`,
    );
  }

  // Búsqueda de texto completo (Requisito 7.1)
  if (searchQuery) {
    conditions.push(
      sql`${notes.searchVector} @@ plainto_tsquery('spanish', ${searchQuery})`,
    );
  }

  // Filtro por etiqueta (Requisito 7.4)
  if (tagId) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM ${noteTags} WHERE ${noteTags.noteId} = ${notes.id} AND ${noteTags.tagId} = ${tagId})`,
    );
  }

  // Query con todas las condiciones
  // Si hay búsqueda, ordenar por relevancia (ts_rank); si no, por fecha (Req 7.2)
  const selectFields: any = {
    id: notes.id,
    title: notes.title,
    body: notes.body,
    isPinned: notes.isPinned,
    updatedAt: notes.updatedAt,
  };

  // Añadir relevancia si hay búsqueda
  if (searchQuery) {
    selectFields.relevance = sql<number>`ts_rank(${notes.searchVector}, plainto_tsquery('spanish', ${searchQuery}))`;
  }

  const rows = await db
    .select(selectFields)
    .from(notes)
    .where(and(...conditions))
    .orderBy(
      ...(searchQuery
        ? [desc(sql`ts_rank(${notes.searchVector}, plainto_tsquery('spanish', ${searchQuery}))`), desc(notes.isPinned), desc(notes.id)]
        : [desc(notes.isPinned), desc(notes.updatedAt), desc(notes.id)]
      )
    )
    .limit(limit + 1);

  // Determinar si hay más páginas
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;

  // Generar extracto y derivar título (Requisito 4.7)
  // Cargar etiquetas para todas las notas en una sola query
  const noteIds = items.map((row) => row.id);
  const allNoteTags = noteIds.length > 0
    ? await db.query.noteTags.findMany({
        where: sql`${noteTags.noteId} IN (${sql.join(noteIds.map(id => sql`${id}`), sql`, `)})`,
        with: { tag: true },
      })
    : [];

  const tagsByNoteId = new Map<string, Array<{ id: string; name: string; color: string }>>();
  for (const nt of allNoteTags) {
    if (!tagsByNoteId.has(nt.noteId)) {
      tagsByNoteId.set(nt.noteId, []);
    }
    tagsByNoteId.get(nt.noteId)!.push({
      id: nt.tag.id,
      name: nt.tag.name,
      color: nt.tag.color,
    });
  }

  const listItems: NoteListItem[] = items.map((row) => ({
    id: row.id,
    title: row.title || deriveTitle(row.body),
    excerpt: generateExcerpt(row.body),
    isPinned: row.isPinned,
    tags: tagsByNoteId.get(row.id) || [],
    updatedAt: row.updatedAt,
  }));

  // Cursor para la siguiente página (codificado en base64url)
  let nextCursor: string | null = null;
  if (hasMore && items.length > 0) {
    const lastItem = items[items.length - 1];
    // Importar encodeCursor dinámicamente para evitar dependencia circular
    const { encodeCursor } = await import('../../lib/cursor.js');
    nextCursor = encodeCursor(lastItem.isPinned, lastItem.updatedAt, lastItem.id);
  }

  return { items: listItems, nextCursor };
}

/**
 * Deriva un título de la primera línea del cuerpo si el título está vacío.
 * Requisito 4.7.
 */
function deriveTitle(body: string): string {
  if (!body) return 'Sin título';
  const firstLine = body.split('\n')[0];
  return firstLine.substring(0, 60) || 'Sin título';
}

/**
 * Genera un extracto de ~160 caracteres del cuerpo, sin Markdown.
 */
function generateExcerpt(body: string): string {
  // Remover sintaxis Markdown simple (headers, asteriscos, enlaces)
  const plain = body
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  return plain.substring(0, 160).trim();
}
