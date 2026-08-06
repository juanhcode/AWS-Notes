# Task 7.3 Verification: Service Layer Parameter Handling

## Summary
The `notes.service.ts` file already correctly handles all required parameters for the `listNotes` function and combines filters cumulatively as specified in the design.

## Parameters Handled

### 1. `q` (Search Query - Requirement 7.1)
- **Type**: `string` (optional)
- **Passed as**: `searchQuery` to repository
- **Purpose**: Full-text search on note title and body using PostgreSQL's `tsvector`

### 2. `tag` (Tag Filter - Requirement 7.4)
- **Type**: `string` (UUID, optional)
- **Passed as**: `tagId` to repository
- **Purpose**: Filter notes by associated tag

### 3. `view` (Note State - Requirement 8.6)
- **Type**: `'active' | 'archived' | 'trashed' | 'pinned'` (optional, defaults to 'active')
- **Passed as**: `view` to repository
- **Purpose**: Filter by note state (active, archived, trashed, pinned)
- **Default**: `'active'` - excludes archived and deleted notes

### 4. `cursor` (Pagination - Requirement 5.2)
- **Type**: `{ isPinned: boolean; updatedAt: Date; id: string }` (optional)
- **Decoded from**: base64url string in controller using `decodeCursor()`
- **Passed as**: `cursor` to repository
- **Purpose**: Cursor-based pagination for efficient large result sets

### 5. `limit` (Page Size - Requirement 5.2)
- **Type**: `number` (optional, defaults to 20 in repository)
- **Validated**: Must be between 1 and 100
- **Passed as**: `limit` to repository
- **Purpose**: Maximum number of results per page

## Implementation Flow

```
Route (GET /notes)
  ↓ [validates query params with listNotesSchema]
Controller (listNotes)
  ↓ [extracts: q, tag, view, cursor, limit]
  ↓ [decodes cursor from base64url]
  ↓ [parses limit to number]
Service (listNotes)
  ↓ [passes userId + options object]
Repository (listNotes)
  ↓ [builds SQL WHERE conditions]
  ↓ [combines filters with AND logic]
  ↓ [executes query with Drizzle ORM]
  ↓ [returns items + nextCursor]
```

## Service Implementation

```typescript
export async function listNotes(
  userId: string,
  options: {
    view?: 'active' | 'archived' | 'trashed' | 'pinned';
    searchQuery?: string;   // ← from 'q' parameter
    tagId?: string;         // ← from 'tag' parameter
    cursor?: { isPinned: boolean; updatedAt: Date; id: string };
    limit?: number;
  },
): Promise<{ items: notesRepo.NoteListItem[]; nextCursor: string | null }> {
  return await notesRepo.listNotes({ userId, ...options });
}
```

## Cumulative Filtering Logic (Repository Layer)

All filters are combined using SQL `AND` conditions:

```typescript
const conditions = [eq(notes.userId, userId)];

// 1. View filter (active/archived/trashed/pinned)
if (view === 'active') {
  conditions.push(isNull(notes.archivedAt), isNull(notes.deletedAt));
} else if (view === 'archived') {
  conditions.push(not(isNull(notes.archivedAt)), isNull(notes.deletedAt));
} else if (view === 'trashed') {
  conditions.push(not(isNull(notes.deletedAt)));
} else if (view === 'pinned') {
  conditions.push(eq(notes.isPinned, true), isNull(notes.archivedAt), isNull(notes.deletedAt));
}

// 2. Pagination cursor
if (cursor) {
  conditions.push(
    sql`(${notes.isPinned}, ${notes.updatedAt}, ${notes.id}) < (${cursor.isPinned}, ${cursor.updatedAt}, ${cursor.id})`,
  );
}

// 3. Search query (full-text search)
if (searchQuery) {
  conditions.push(
    sql`${notes.searchVector} @@ plainto_tsquery('spanish', ${searchQuery})`,
  );
}

// 4. Tag filter
if (tagId) {
  conditions.push(
    sql`EXISTS (SELECT 1 FROM ${noteTags} WHERE ${noteTags.noteId} = ${notes.id} AND ${noteTags.tagId} = ${tagId})`,
  );
}

// All conditions combined with AND
const rows = await db
  .select(...)
  .from(notes)
  .where(and(...conditions))  // ← Cumulative filtering
  .orderBy(desc(notes.isPinned), desc(notes.updatedAt), desc(notes.id))
  .limit(limit + 1);
```

## Test Coverage

Created `notes.cumulative-filters.test.ts` with 11 comprehensive tests:

✅ debe filtrar solo por búsqueda de texto (q)
✅ debe filtrar solo por etiqueta (tag)
✅ debe filtrar solo por vista (view)
✅ **debe combinar búsqueda y etiqueta acumulativamente (Req 7.4)**
✅ **debe combinar búsqueda, etiqueta y vista acumulativamente**
✅ **debe combinar vista y etiqueta acumulativamente**
✅ debe respetar el límite de paginación con filtros
✅ **debe paginar con cursor y mantener los filtros**
✅ debe devolver array vacío cuando ninguna nota cumple todos los filtros
✅ debe excluir notas eliminadas de vistas que no sean trashed
✅ debe incluir notas eliminadas solo en vista trashed con otros filtros

**All tests passed: 11/11** ✅

## Example Usage

### Single filter
```
GET /api/notes?q=proyecto
→ Returns active notes containing "proyecto"
```

### Two filters (cumulative)
```
GET /api/notes?q=proyecto&tag=abc-123
→ Returns active notes containing "proyecto" AND tagged with "abc-123"
```

### Three filters (cumulative)
```
GET /api/notes?q=proyecto&tag=abc-123&view=archived
→ Returns archived notes containing "proyecto" AND tagged with "abc-123"
```

### With pagination
```
GET /api/notes?tag=abc-123&limit=10&cursor=eyJpc1Bpbm5lZCI...
→ Returns next 10 notes with tag "abc-123" after the cursor position
```

## Validation

- Schema validation: `listNotesSchema` from `@notas/shared`
- Parameter validation happens in middleware before reaching the service
- Invalid cursor throws `InvalidCursorError` (400)
- Invalid tag UUID throws Zod validation error (400)
- Limit must be between 1 and 100

## Requirements Coverage

✅ **Requirement 5**: Listado y navegación de notas
  - 5.1: List notes ordered by modification date
  - 5.2: Cursor-based pagination
  - 5.3: Pinned notes shown first

✅ **Requirement 7**: Búsqueda de texto completo
  - 7.1: Full-text search on title and body
  - 7.4: **Cumulative filtering (search + tag)**

✅ **Requirement 8**: Archivar, eliminar y restaurar
  - 8.6: Exclude archived and deleted by default

## Conclusion

**Task 7.3 is COMPLETE**. The service layer in `notes.service.ts` already correctly:
1. Accepts all required parameters (q, tag, view, cursor, limit)
2. Validates them through Zod schemas
3. Passes them to the repository
4. Combines filters cumulatively in the repository WHERE clause
5. Is fully tested with 11 passing integration tests

No changes to the service layer are needed - it was already implemented correctly.
