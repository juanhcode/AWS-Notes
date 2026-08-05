# Design Document

## Overview

Monorepo con dos paquetes desplegables (`apps/api` y `apps/web`) y un paquete
compartido de tipos y esquemas de validación (`packages/shared`). El backend es
una API REST sin estado salvo por la tabla de refresh tokens; el frontend es una
SPA que consume esa API.

La decisión estructural que gobierna el resto del diseño es que **el filtro por
`user_id` vive en la capa de repositorio**, no en los controladores. Ningún
método de repositorio expone una firma que permita consultar notas sin indicar
el propietario, de modo que olvidarlo sea un error de compilación y no un
agujero de seguridad.

### Stack y versiones

Versiones verificadas contra el registro npm el 5 de agosto de 2026.

| Paquete | Versión | Rol |
|---|---|---|
| typescript | 7.0.2 | Lenguaje en los tres paquetes |
| express | 5.2.1 | Servidor HTTP |
| drizzle-orm | 0.45.2 | Query builder tipado |
| drizzle-kit | 0.31.10 | Generación y aplicación de migraciones |
| pg | 8.22.0 | Driver de PostgreSQL |
| zod | 4.4.3 | Validación de entradas y variables de entorno |
| argon2 | 0.45.1 | Hash de contraseñas |
| jsonwebtoken | 9.0.3 | Firma y verificación del access token |
| helmet | 8.3.0 | Cabeceras de seguridad |
| express-rate-limit | 8.6.2 | Límite de intentos en rutas de auth |
| react | 19.2.8 | UI |
| vite | 8.2.0 | Build y dev server del frontend |
| @tanstack/react-query | 5.101.4 | Estado del servidor en el cliente |
| react-router-dom | 7.18.2 | Enrutado |
| marked | 18.0.9 | Render de Markdown |
| dompurify | 3.4.13 | Saneado del HTML resultante |
| vitest | 4.1.10 | Pruebas |
| PostgreSQL | 17 | Base de datos (imagen `postgres:17-alpine`) |
| Node.js | 22 LTS | Runtime (v22.19.0 instalado en la máquina) |

Dos avisos sobre versiones que conviene tener presentes:

**TypeScript 7** es el compilador reescrito en Go. Es la versión actual del
registro y la doy por defecto, pero no he verificado la compatibilidad de
drizzle-kit ni de los plugins de Vite con ella. Si aparece fricción en el
arranque, la salida es fijar `typescript@5.9.x`, que no cambia nada del diseño.

**Express 5** cambia el manejo de errores respecto a la 4: las promesas
rechazadas en un handler `async` se propagan solas al middleware de error, así
que no hace falta el envoltorio `asyncHandler` habitual en Express 4.

## Architecture

```mermaid
graph TB
    subgraph Cliente
        UI[React SPA]
        RQ[TanStack Query]
        UI --> RQ
    end

    subgraph Servidor["apps/api"]
        MW[Middleware: helmet, cors, rateLimit, requireAuth]
        RT[Routes]
        CT[Controllers]
        SV[Services]
        RP[Repositories]
        MW --> RT --> CT --> SV --> RP
    end

    DB[(PostgreSQL 17)]

    RQ -->|JSON + Bearer token| MW
    RP -->|Drizzle| DB
```

### Responsabilidad de cada capa

| Capa | Hace | No hace |
|---|---|---|
| Routes | Declara rutas y encadena middleware | Lógica |
| Controllers | Valida con Zod, extrae `userId` del token, da forma a la respuesta | Acceso a datos |
| Services | Reglas de negocio, orquesta repositorios, decide errores de dominio | Conocer HTTP |
| Repositories | Consultas Drizzle, siempre con `userId` en la firma | Reglas de negocio |

Los servicios no importan nada de Express. Esto permite probarlos sin levantar
el servidor y es la razón de separar controladores de servicios en un proyecto
de este tamaño.

### Estructura de carpetas

```
.
├── docker-compose.yml
├── package.json                 # workspaces
├── .env.example
├── packages/shared/src/
│   ├── schemas/                 # esquemas Zod compartidos
│   └── types/                   # tipos derivados de los esquemas
├── apps/api/
│   ├── drizzle.config.ts
│   ├── drizzle/                 # migraciones SQL generadas
│   └── src/
│       ├── index.ts             # arranque
│       ├── app.ts              # construcción de la app Express (testeable)
│       ├── env.ts              # validación de entorno con Zod
│       ├── db/
│       │   ├── client.ts
│       │   ├── schema.ts
│       │   └── seed.ts
│       ├── middleware/
│       │   ├── requireAuth.ts
│       │   ├── validate.ts
│       │   └── errorHandler.ts
│       ├── modules/
│       │   ├── auth/            # routes, controller, service, repository
│       │   ├── notes/
│       │   └── tags/
│       └── lib/
│           ├── errors.ts        # AppError y subclases
│           ├── tokens.ts
│           └── cursor.ts
└── apps/web/src/
    ├── main.tsx
    ├── router.tsx
    ├── features/
    │   ├── auth/
    │   ├── notes/
    │   └── tags/
    ├── components/
    └── lib/
        ├── apiClient.ts         # fetch con refresh automático
        └── queryKeys.ts
```

Agrupo el backend por módulo de dominio (`auth`, `notes`, `tags`) en lugar de por
tipo de archivo. Con tres dominios la diferencia es menor, pero mantiene juntos
los archivos que se editan a la vez.

## Data Models

### Esquema Drizzle

```ts
// apps/api/src/db/schema.ts
import { sql } from 'drizzle-orm';
import {
  pgTable, uuid, text, boolean, timestamp,
  index, uniqueIndex, primaryKey, customType,
} from 'drizzle-orm/pg-core';

const tsvector = customType<{ data: string; driverData: string }>({
  dataType: () => 'tsvector',
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
    .$onUpdate(() => new Date()),
}, (t) => [
  // Unicidad insensible a mayúsculas: evita cuentas duplicadas por capitalización
  uniqueIndex('users_email_lower_key').on(sql`lower(${t.email})`),
]);

export const refreshTokens = pgTable('refresh_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('refresh_tokens_hash_key').on(t.tokenHash),
  index('refresh_tokens_user_idx').on(t.userId),
]);

export const notes = pgTable('notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default(''),
  body: text('body').notNull().default(''),
  isPinned: boolean('is_pinned').notNull().default(false),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  searchVector: tsvector('search_vector').generatedAlwaysAs(
    sql`to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(body, ''))`,
  ),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
    .$onUpdate(() => new Date()),
}, (t) => [
  index('notes_user_updated_idx').on(t.userId, t.updatedAt.desc(), t.id.desc()),
  index('notes_user_deleted_idx').on(t.userId, t.deletedAt),
  index('notes_search_idx').using('gin', t.searchVector),
]);

export const tags = pgTable('tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  color: text('color').notNull().default('#6b7280'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('tags_user_name_key').on(t.userId, sql`lower(${t.name})`),
]);

export const noteTags = pgTable('note_tags', {
  noteId: uuid('note_id').notNull().references(() => notes.id, { onDelete: 'cascade' }),
  tagId: uuid('tag_id').notNull().references(() => tags.id, { onDelete: 'cascade' }),
}, (t) => [
  primaryKey({ columns: [t.noteId, t.tagId] }),
  index('note_tags_tag_idx').on(t.tagId),
]);
```

### Decisiones del modelo y su motivo

**`search_vector` como columna generada** en lugar de calcularla al insertar. La
base de datos la mantiene siempre coherente, incluso si algún día se escribe con
SQL directo. Cubre el Requisito 7.1.

**Índice compuesto `(user_id, updated_at DESC, id DESC)`.** El `id` como último
criterio hace el orden total y determinista, que es lo que necesita la
paginación por cursor cuando dos notas comparten `updated_at` al milisegundo.

**`archived_at` y `deleted_at` como marcas de tiempo** y no como booleanos. Un
booleano responde «está archivada»; una fecha responde además «desde cuándo»,
que es justo lo que necesita la purga a 30 días del Requisito 8.5.

**`ON DELETE CASCADE` desde `users`.** Borrar una cuenta arrastra sus notas,
etiquetas y tokens sin lógica en la aplicación.

**Tabla `refresh_tokens` con hash, no con el token.** Si se filtra la base de
datos, los tokens no son reutilizables. Es el mismo razonamiento que aplica a las
contraseñas. `revoked_at` da soporte al cierre de sesión del Requisito 2.4.

**Unicidad de etiqueta por `(user_id, lower(name))`.** Sostiene la reutilización
por nombre del Requisito 6.2 y hace que «Trabajo» y «trabajo» sean la misma.

Aviso de implementación: drizzle-kit genera bien columnas generadas e índices
GIN, pero los índices únicos sobre expresiones (`lower(email)`) suelen requerir
retocar a mano el SQL de la migración. Conviene revisar el archivo generado antes
de aplicarlo, y una vez revisado no volver a editarlo.

### Cursor de paginación

El cursor es `base64url(updatedAt.toISOString() + '|' + id)`. Se decodifica en
`lib/cursor.ts` y se traduce a una comparación de tuplas, que PostgreSQL resuelve
con el índice compuesto:

```sql
WHERE user_id = $1
  AND (updated_at, id) < ($cursorUpdatedAt, $cursorId)
ORDER BY is_pinned DESC, updated_at DESC, id DESC
LIMIT $limit
```

Un cursor corrupto o no decodificable produce `400 INVALID_CURSOR`, nunca un
resultado silenciosamente vacío.

## Components and Interfaces

### Contrato de la API

Todas las rutas bajo `/api`. Las protegidas exigen `Authorization: Bearer
<accessToken>`.

| Método | Ruta | Cuerpo / Query | Respuesta | Requisito |
|---|---|---|---|---|
| POST | `/auth/register` | `{email, password, displayName?}` | `201 {user, accessToken}` + cookie | 1 |
| POST | `/auth/login` | `{email, password}` | `200 {user, accessToken}` + cookie | 2.1 |
| POST | `/auth/refresh` | cookie | `200 {accessToken}` + cookie rotada | 2.3 |
| POST | `/auth/logout` | cookie | `204` | 2.4 |
| GET | `/me` | — | `200 {user}` | 2 |
| GET | `/notes` | `q, tag, view, cursor, limit` | `200 {items, nextCursor}` | 5, 7, 8 |
| POST | `/notes` | `{title?, body?, tagIds?}` | `201 {note}` | 4.1 |
| GET | `/notes/:id` | — | `200 {note}` | 4 |
| PATCH | `/notes/:id` | `{title?, body?, isPinned?}` | `200 {note}` | 4.2 |
| DELETE | `/notes/:id` | — | `204` (borrado suave) | 8.2 |
| POST | `/notes/:id/archive` | `{archived: boolean}` | `200 {note}` | 8.1 |
| POST | `/notes/:id/restore` | — | `200 {note}` | 8.3 |
| PUT | `/notes/:id/tags` | `{tagIds: string[]}` | `200 {note}` | 6.3 |
| DELETE | `/notes/trash` | — | `204` | 8.4 |
| GET | `/tags` | — | `200 {items}` | 6 |
| POST | `/tags` | `{name, color?}` | `201 {tag}` | 6.1, 6.2 |
| PATCH | `/tags/:id` | `{name?, color?}` | `200 {tag}` | 6 |
| DELETE | `/tags/:id` | — | `204` | 6.5 |

Notas sobre el contrato:

`view` toma `active` (por defecto), `archived`, `trashed` o `pinned`. Un
parámetro enumerado es más claro que tres booleanos que podrían combinarse de
formas sin sentido, y hace explícita la exclusión por defecto del Requisito 8.6.

`PUT /notes/:id/tags` reemplaza el conjunto completo de etiquetas en lugar de
añadir y quitar una a una. El editor conoce el estado final deseado, y así una
edición de etiquetas es una sola petición idempotente.

`DELETE /notes/trash` se declara antes que `DELETE /notes/:id` en el router,
porque en otro orden Express interpretaría `trash` como un `:id`.

### Forma de las respuestas

```ts
// Nota en el listado (sin cuerpo completo)
type NoteListItem = {
  id: string;
  title: string;          // derivado de la 1.ª línea si está vacío (Req 4.7)
  excerpt: string;        // primeros ~160 caracteres del cuerpo, sin Markdown
  isPinned: boolean;
  tags: { id: string; name: string; color: string }[];
  updatedAt: string;      // ISO 8601
};

// Nota completa
type Note = NoteListItem & {
  body: string;
  archivedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
};
```

El listado no devuelve el cuerpo completo. Con notas largas la diferencia de
carga útil es notable, y la lista solo necesita el extracto.

### Flujo de autenticación

```mermaid
sequenceDiagram
    participant W as Web (SPA)
    participant A as API
    participant D as PostgreSQL

    W->>A: POST /auth/login
    A->>D: buscar usuario por lower(email)
    A->>A: argon2.verify
    A->>D: insertar refresh_tokens (hash)
    A-->>W: 200 accessToken + Set-Cookie refreshToken

    W->>A: GET /notes (Bearer accessToken)
    A-->>W: 200 items

    Note over W,A: el access token expira a los 15 min
    W->>A: GET /notes (token expirado)
    A-->>W: 401 TOKEN_EXPIRED
    W->>A: POST /auth/refresh (cookie)
    A->>D: validar hash, no revocado, no expirado
    A->>D: revocar el anterior e insertar el nuevo
    A-->>W: 200 accessToken + cookie rotada
    W->>A: reintento de GET /notes
    A-->>W: 200 items
```

El access token se guarda solo en memoria del módulo `apiClient`, nunca en
`localStorage`. Al recargar la página se recupera la sesión con una llamada a
`/auth/refresh`, que usa la cookie `httpOnly`. Esto deja el contenido de las
notas fuera del alcance de un XSS que consiga leer el almacenamiento local.

**Rotación con detección de reuso.** Cada refresh revoca el token usado y emite
uno nuevo. Si llega un refresh con un token ya revocado, se revocan todos los
tokens de ese usuario y se responde 401: es la señal de que un token fue
robado.

El `apiClient` serializa los refresh concurrentes en una sola promesa
compartida. Sin eso, cinco peticiones que expiran a la vez disparan cinco
refresh, y con rotación activa cuatro de ellos fallarían y cerrarían la sesión.

### Frontend

Layout de tres zonas (Requisito 9.1) con `react-router` gobernando qué nota está
abierta, de forma que la URL sea compartible y el botón atrás funcione:

```
/login, /register
/notes                    → listado, editor vacío
/notes/:id                → listado + editor de esa nota
/notes?view=archived|trashed&tag=<id>&q=<texto>
```

Componentes principales:

| Componente | Responsabilidad |
|---|---|
| `AppLayout` | Tres zonas, colapso a pila en móvil |
| `Sidebar` | Vistas, lista de etiquetas, botón de nueva nota |
| `NoteList` | Listado paginado, scroll infinito con `useInfiniteQuery` |
| `SearchInput` | Campo de búsqueda con debounce de 300 ms |
| `NoteEditor` | Textarea de Markdown, autoguardado, indicador de estado |
| `MarkdownPreview` | `marked` + `DOMPurify.sanitize` |
| `TagPicker` | Asignación de etiquetas, creación al vuelo |
| `SaveStatus` | Región `aria-live="polite"` con guardando/guardado/error |

El autoguardado (Requisito 4.2) es un hook `useAutosave` que combina un debounce
de 800 ms con una mutación optimista de TanStack Query. Ante un fallo mantiene el
texto local y reintenta con retroceso exponencial, sin revertir lo escrito, que
es lo que exige el Requisito 4.4.

**Saneado del Markdown.** `marked` genera HTML y `DOMPurify` lo limpia antes de
insertarlo. El orden importa: sanear siempre después de renderizar, nunca antes,
porque el saneado del texto fuente no impide construir HTML peligroso al
renderizar. Cubre el Requisito 4.6.

## Error Handling

Una jerarquía `AppError` en `lib/errors.ts` que lleva código, estado HTTP y
detalles opcionales. Los servicios lanzan errores de dominio; un único
middleware final los traduce a HTTP.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Los datos enviados no son válidos",
    "details": [{ "field": "email", "message": "Formato de correo inválido" }]
  }
}
```

| Código | HTTP | Cuándo |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Falla un esquema Zod (Req 1.3) |
| `INVALID_CURSOR` | 400 | Cursor no decodificable |
| `UNAUTHENTICATED` | 401 | Sin token o con firma inválida |
| `TOKEN_EXPIRED` | 401 | Access token caducado; dispara el refresh |
| `INVALID_CREDENTIALS` | 401 | Login fallido, mensaje genérico (Req 2.2) |
| `FORBIDDEN` | 403 | Recurso de otro usuario (Req 3.2, 3.5) |
| `NOT_FOUND` | 404 | El `id` no existe para nadie (Req 3.4) |
| `EMAIL_TAKEN` | 409 | Correo ya registrado, mensaje genérico (Req 1.2) |
| `RATE_LIMITED` | 429 | Superado el límite de intentos (Req 1.5) |
| `INTERNAL_ERROR` | 500 | Todo lo no previsto |

El middleware de error registra la traza completa en el servidor y devuelve al
cliente solo código y mensaje. Un `INTERNAL_ERROR` nunca expone el mensaje
original de la excepción, que puede contener fragmentos de SQL o rutas de
archivos.

### Cómo se distingue 403 de 404

Es la única parte del diseño donde hace falta una consulta extra. Para
diferenciar «no existe» de «no es tuya» según los Requisitos 3.2 y 3.4, el
repositorio busca la nota por `id` sin filtrar por usuario y compara el
propietario:

```ts
async function getOwned(noteId: string, userId: string) {
  const row = await db.query.notes.findFirst({ where: eq(notes.id, noteId) });
  if (!row) throw new NotFoundError();
  if (row.userId !== userId) throw new ForbiddenError();
  return row;
}
```

Esta es la excepción deliberada a la regla de «siempre filtrar por `user_id` en
la consulta», y por eso vive en una única función que todos los accesos por `id`
reutilizan. Los listados no la usan: ahí el filtro por `user_id` va en el `WHERE`
sin excepción.

## Correctness Properties

Invariantes que deben sostenerse para cualquier entrada, y no solo en los casos
de ejemplo. Sirven como criterio de revisión y como guion de las pruebas.

### Property 1: Aislamiento por usuario

Para todo usuario `u` y toda respuesta de la API, cada nota y cada etiqueta
contenida en ella tiene `user_id = u`. No hay ruta, filtro ni combinación de
parámetros que lo incumpla.

**Validates: Requirements 3.1, 3.2, 3.5**

### Property 2: Exclusividad de estado

Una nota está en exactamente una vista: activa (`archived_at IS NULL AND
deleted_at IS NULL`), archivada o en papelera. Eliminar una nota archivada la
mueve a papelera; nunca aparece en dos listados.

**Validates: Requirements 8.1, 8.2, 8.6**

### Property 3: Paginación sin pérdidas ni duplicados

Recorrer `/notes` siguiendo `nextCursor` hasta agotarlo devuelve cada nota que
cumpla el filtro a lo sumo una vez. Las notas modificadas durante el recorrido
pueden no aparecer, pero ninguna se repite. Se apoya en que
`(is_pinned, updated_at, id)` es un orden total.

**Validates: Requirements 5.1, 5.2, 5.3**

### Property 4: Reversibilidad de archivar y eliminar

Archivar y después restaurar deja la nota en el mismo estado observable que
tenía antes, salvo `updated_at`. Lo mismo para eliminar y restaurar mientras no
se haya purgado.

**Validates: Requirements 8.3**

### Property 5: Idempotencia de la asignación de etiquetas

Aplicar `PUT /notes/:id/tags` con el mismo `tagIds` dos veces produce el mismo
estado que aplicarlo una vez.

**Validates: Requirements 6.3**

### Property 6: Consumo único del refresh token

Cada refresh token se canjea con éxito como máximo una vez. Un segundo canje del
mismo token revoca todos los tokens del usuario.

**Validates: Requirements 2.3, 2.4**

### Property 7: Markdown inerte

Para cualquier cuerpo de nota, el HTML insertado en el DOM no contiene
`<script>`, atributos `on*` ni URLs con esquema `javascript:`. La propiedad se
enuncia sobre la salida y no sobre la entrada, porque la entrada es texto libre
por diseño.

**Validates: Requirements 4.6**

### Property 8: Coherencia del vector de búsqueda

Tras cualquier escritura, `search_vector` corresponde al `title` y `body`
actuales. La garantiza PostgreSQL al ser columna generada, no la aplicación.

**Validates: Requirements 7.1, 7.2**

## Testing Strategy

Vitest en los tres paquetes, con una base de datos real para las pruebas de
integración. Un Postgres en Docker se levanta en segundos y evita simular el
comportamiento de `tsvector`, las columnas generadas y las restricciones únicas,
que es justo donde se concentran los errores de este diseño.

| Nivel | Objetivo | Herramientas |
|---|---|---|
| Unitario | Servicios con repositorios sustituidos, `cursor.ts`, derivación de título y extracto | Vitest |
| Integración | Repositorios y rutas contra Postgres real, en transacción con rollback | Vitest + Supertest |
| Componente | Editor, autoguardado, búsqueda con debounce | Vitest + React Testing Library |

El servicio `db-test` en Compose usa un puerto y un volumen distintos del de
desarrollo, para que ejecutar pruebas no toque los datos con los que se está
trabajando.

Casos que conviene cubrir sí o sí, porque son los que rompen en silencio:

- Pedir por `id` una nota de otro usuario devuelve 403 y no filtra su contenido
- El listado excluye archivadas y eliminadas sin pedirlo (Req 8.6)
- La paginación no repite ni omite notas cuando se edita una durante el recorrido
- Un refresh token reusado revoca toda la sesión del usuario
- El Markdown con `<script>` y con `<img onerror=...>` se renderiza inerte
- Crear una etiqueta con nombre existente en otra capitalización reutiliza la existente

## Security Considerations

- Contraseñas con argon2id y parámetros por defecto de la librería
- Refresh tokens de 256 bits de entropía, almacenados como hash SHA-256
- Cookie `httpOnly`, `Secure`, `SameSite=Strict`, `path=/api/auth`
- `helmet` con CSP restrictiva; sin `unsafe-inline` en producción
- CORS limitado al origen del frontend, con `credentials: true`
- Límite de 5 intentos por IP cada 15 minutos en `register`, `login` y `refresh`
- Todas las consultas parametrizadas por Drizzle; sin concatenación de SQL
- Los secretos solo por variables de entorno, validadas al arrancar (Req 10.3)
- `.env.example` sin valores reales (Req 10.5)

Pendiente para producción, fuera del alcance del MVP: rotación del secreto de
firma JWT, y purga programada de la papelera como tarea externa en lugar de un
temporizador dentro del proceso de la API.
