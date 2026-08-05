# Implementation Plan

## Overview

Plan de implementación para la aplicación de notas personales. El orden de ejecución parte de la infraestructura (monorepo, Docker, BD), sigue con los módulos de backend por dominio, y termina con el frontend consumiendo la API.

## Task Dependency Graph

```mermaid
flowchart TD
    T1[Task 1: Monorepo y Docker Compose]
    T2[Task 2: Esquema de BD y migraciones]
    T3[Task 3: Configuración del backend]
    T4[Task 4: Módulo de autenticación]
    T5[Task 5: Módulo de notas - CRUD]
    T6[Task 6: Módulo de etiquetas]
    T7[Task 7: Búsqueda y paginación]
    T8[Task 8: Archivar, eliminar y restaurar]
    T9[Task 9: Seed de datos de ejemplo]
    T10[Task 10: Configuración del frontend]
    T11[Task 11: Autenticación en el frontend]
    T12[Task 12: Layout y navegación]
    T13[Task 13: Listado de notas]
    T14[Task 14: Editor de notas con autoguardado]
    T15[Task 15: Etiquetas en el frontend]
    T16[Task 16: Búsqueda en el frontend]
    T17[Task 17: Archivar, eliminar y papelera en el frontend]
    T18[Task 18: Accesibilidad y responsive]

    T1 --> T2
    T1 --> T3
    T2 --> T3
    T3 --> T4
    T3 --> T5
    T3 --> T6
    T5 --> T7
    T5 --> T8
    T6 --> T7
    T4 --> T9
    T5 --> T9
    T6 --> T9
    T1 --> T10
    T10 --> T11
    T4 --> T11
    T11 --> T12
    T12 --> T13
    T5 --> T13
    T13 --> T14
    T12 --> T15
    T6 --> T15
    T13 --> T16
    T7 --> T16
    T13 --> T17
    T8 --> T17
    T12 --> T18
    T14 --> T18
```

```json
{
  "waves": [
    { "name": "Wave 1 - Infrastructure", "tasks": [1] },
    { "name": "Wave 2 - Database & Backend Core", "tasks": [2, 3] },
    { "name": "Wave 3 - Backend Modules", "tasks": [4, 5, 6] },
    { "name": "Wave 4 - Backend Features", "tasks": [7, 8, 9] },
    { "name": "Wave 5 - Frontend Core", "tasks": [10, 11, 12] },
    { "name": "Wave 6 - Frontend Features", "tasks": [13, 14, 15, 16, 17] },
    { "name": "Wave 7 - Polish", "tasks": [18] }
  ]
}
```

## Tasks

- [x] 1. Monorepo, Docker Compose y configuración base
  **Covers:** Requirement 10.1, 10.5 | Design: Architecture (estructura de carpetas)
  - [x] 1.1 Crear `package.json` raíz con workspaces (`apps/api`, `apps/web`, `packages/shared`)
  - [x] 1.2 Crear `docker-compose.yml` con servicio PostgreSQL 17 (imagen `postgres:17-alpine`, volumen persistente, credenciales de desarrollo) y servicio `db-test` en puerto distinto
  - [x] 1.3 Crear `.env.example` con todas las variables necesarias (DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN) sin secretos reales
  - [x] 1.4 Crear `.gitignore` con `node_modules`, `dist`, `.env`, volúmenes de Docker
  - [x] 1.5 Crear `packages/shared/package.json` y `packages/shared/tsconfig.json` con TypeScript y exports configurados
  - [x] 1.6 Crear `apps/api/package.json`, `apps/api/tsconfig.json` con dependencias del diseño (express, drizzle-orm, pg, zod, argon2, jsonwebtoken, helmet, express-rate-limit)
  - [x] 1.7 Crear `apps/web/package.json`, `apps/web/tsconfig.json` y configuración de Vite con dependencias del diseño (react, react-router-dom, @tanstack/react-query, marked, dompurify)

- [ ] 2. Esquema de base de datos y migraciones
  **Covers:** Requirement 10.2 | Design: Data Models (esquema Drizzle)
  - [ ] 2.1 Crear `apps/api/src/db/schema.ts` con tablas `users`, `refresh_tokens`, `notes`, `tags`, `note_tags` según el diseño, incluyendo índices, restricciones únicas y columna generada `search_vector`
  - [ ] 2.2 Crear `apps/api/drizzle.config.ts` apuntando al esquema y a la carpeta `drizzle/` para migraciones
  - [ ] 2.3 Generar la migración SQL inicial con `drizzle-kit generate` y revisar el SQL generado (ajustar índices sobre expresiones si es necesario)
  - [ ] 2.4 Crear script npm `db:migrate` que aplique las migraciones con `drizzle-kit migrate`

- [ ] 3. Configuración del backend (Express, middleware, errores)
  **Covers:** Requirement 10.3 | Design: Architecture, Error Handling
  - [ ] 3.1 Crear `apps/api/src/env.ts` con validación de variables de entorno usando Zod; si falta alguna, fallar con mensaje indicando cuál falta
  - [ ] 3.2 Crear `apps/api/src/db/client.ts` con la conexión a PostgreSQL usando `pg` y Drizzle
  - [ ] 3.3 Crear `apps/api/src/lib/errors.ts` con la jerarquía `AppError` y subclases (`ValidationError`, `UnauthenticatedError`, `ForbiddenError`, `NotFoundError`, `RateLimitedError`) según la tabla del diseño
  - [ ] 3.4 Crear `apps/api/src/middleware/errorHandler.ts` que traduzca `AppError` a respuesta JSON `{error: {code, message, details?}}` y registre traza sin exponer detalles internos
  - [ ] 3.5 Crear `apps/api/src/middleware/validate.ts` como middleware genérico de validación Zod que lance `ValidationError` con detalles por campo
  - [ ] 3.6 Crear `apps/api/src/app.ts` que construya la app Express con helmet, cors, JSON parser y errorHandler montado al final
  - [ ] 3.7 Crear `apps/api/src/index.ts` como punto de entrada que valide env, conecte DB y arranque el servidor

- [ ] 4. Módulo de autenticación (registro, login, refresh, logout)
  **Covers:** Requirements 1, 2 | Design: Flujo de autenticación, Security
  - [ ] 4.1 Crear `apps/api/src/lib/tokens.ts` con funciones para generar/verificar access token (JWT 15 min) y generar refresh tokens (256 bits entropía, almacenar como SHA-256)
  - [ ] 4.2 Crear `apps/api/src/modules/auth/auth.repository.ts` con operaciones sobre `users` y `refresh_tokens` (crear usuario, buscar por email, insertar token, buscar token por hash, revocar token, revocar todos)
  - [ ] 4.3 Crear `apps/api/src/modules/auth/auth.service.ts` con lógica de registro (hash argon2, error genérico si email existe), login (verificación argon2, error genérico), refresh (rotación con detección de reuso) y logout
  - [ ] 4.4 Crear `apps/api/src/middleware/requireAuth.ts` que extraiga y verifique Bearer token, inyecte `userId` en `req`, responda 401 si falla
  - [ ] 4.5 Crear `apps/api/src/modules/auth/auth.controller.ts` con validación Zod y respuestas HTTP para register, login, refresh, logout y GET /me
  - [ ] 4.6 Crear `apps/api/src/modules/auth/auth.routes.ts` con rutas `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/me` y rate limit (5 intentos/15 min por IP)
  - [ ] 4.7 Crear `packages/shared/src/schemas/auth.ts` con esquemas Zod compartidos (`registerSchema`, `loginSchema`)
  - [ ] 4.8 Escribir tests de integración para registro, login, refresh (rotación y detección de reuso) y logout contra Postgres real

- [ ] 5. Módulo de notas - CRUD básico
  **Covers:** Requirements 3, 4 | Design: Components and Interfaces (contrato API notas)
  - [ ] 5.1 Crear `apps/api/src/modules/notes/notes.repository.ts` con: crear nota, obtener nota propia (lógica 403/404), actualizar, listar por usuario (filtro estado), siempre con `userId` en la firma
  - [ ] 5.2 Crear `apps/api/src/lib/cursor.ts` con `encodeCursor` y `decodeCursor` (base64url de `updatedAt|id`), error `INVALID_CURSOR` si corrupto
  - [ ] 5.3 Crear `apps/api/src/modules/notes/notes.service.ts` con lógica de creación (título/cuerpo vacíos), actualización, obtener por id (aislamiento), derivación de título desde primera línea del cuerpo
  - [ ] 5.4 Crear `apps/api/src/modules/notes/notes.controller.ts` con validación Zod y respuestas para POST /notes, GET /notes/:id, PATCH /notes/:id
  - [ ] 5.5 Crear `apps/api/src/modules/notes/notes.routes.ts` montando rutas protegidas con `requireAuth`
  - [ ] 5.6 Crear `packages/shared/src/schemas/notes.ts` con esquemas Zod de creación y edición de notas
  - [ ] 5.7 Escribir tests de integración para CRUD de notas: creación, lectura propia, 403 nota ajena, 404 id inexistente

- [ ] 6. Módulo de etiquetas
  **Covers:** Requirement 6 | Design: Components and Interfaces (contrato API tags)
  - [ ] 6.1 Crear `apps/api/src/modules/tags/tags.repository.ts` con: crear etiqueta (reutilizar por nombre case-insensitive), listar del usuario, actualizar, eliminar (cascada en note_tags), asignar etiquetas a nota (reemplazo completo)
  - [ ] 6.2 Crear `apps/api/src/modules/tags/tags.service.ts` con lógica de reutilización por nombre, validación de propiedad al asociar etiqueta a nota
  - [ ] 6.3 Crear `apps/api/src/modules/tags/tags.controller.ts` con validación Zod y respuestas para GET /tags, POST /tags, PATCH /tags/:id, DELETE /tags/:id, PUT /notes/:id/tags
  - [ ] 6.4 Crear `apps/api/src/modules/tags/tags.routes.ts` montando rutas protegidas
  - [ ] 6.5 Crear `packages/shared/src/schemas/tags.ts` con esquemas Zod de creación y edición de etiquetas
  - [ ] 6.6 Escribir tests de integración para CRUD de etiquetas: creación, reutilización por nombre, eliminación con cascada, 403 al asociar etiqueta ajena

- [ ] 7. Búsqueda de texto completo y paginación por cursor
  **Covers:** Requirements 5, 7 | Design: Data Models (cursor), Components (GET /notes)
  - [ ] 7.1 Extender `notes.repository.ts` con búsqueda por `ts_query('spanish', ...)` contra `search_vector`, ordenada por relevancia (`ts_rank`)
  - [ ] 7.2 Implementar paginación por cursor en el listado: comparación de tuplas `(updated_at, id) < (cursorUpdatedAt, cursorId)` con ORDER BY `is_pinned DESC, updated_at DESC, id DESC` y LIMIT
  - [ ] 7.3 Extender `notes.service.ts` para manejar parámetros `q`, `tag`, `view`, `cursor`, `limit` y combinar filtros acumulativamente
  - [ ] 7.4 Extender `notes.controller.ts` y rutas para GET /notes con query params de búsqueda y paginación, devolviendo `{items, nextCursor}`
  - [ ] 7.5 Escribir tests de integración para búsqueda full-text (español), paginación sin duplicados, filtro combinado texto + etiqueta

- [ ] 8. Archivar, eliminar y restaurar notas
  **Covers:** Requirement 8 | Design: Components (rutas archive, restore, trash)
  - [ ] 8.1 Extender `notes.repository.ts` con operaciones: archivar (set `archived_at`), borrado suave (set `deleted_at`, limpiar `archived_at`), restaurar (limpiar ambas), purgar definitivamente, purgar notas >30 días en papelera
  - [ ] 8.2 Extender `notes.service.ts` con lógica de transiciones de estado (archivada → eliminada pasa a papelera, nunca en dos estados)
  - [ ] 8.3 Crear controlador y rutas para POST /notes/:id/archive, POST /notes/:id/restore, DELETE /notes/:id (borrado suave) y DELETE /notes/trash (purga)
  - [ ] 8.4 Escribir tests de integración para ciclo archivar→restaurar, eliminar→restaurar, purga de papelera y exclusividad de estado

- [ ] 9. Seed de datos de ejemplo
  **Covers:** Requirement 10.4 | Design: Testing Strategy
  - [ ] 9.1 Crear `apps/api/src/db/seed.ts` que cree un usuario de prueba (`demo@example.com` / `demo1234`), notas con Markdown variado, etiquetas con colores y asociaciones nota-etiqueta
  - [ ] 9.2 Crear script npm `db:seed` que ejecute el seed

- [ ] 10. Configuración del frontend (Vite, React, Router, Query)
  **Covers:** Design: Architecture (frontend), Stack
  - [ ] 10.1 Configurar Vite con React + TypeScript, proxy de `/api` al backend en desarrollo
  - [ ] 10.2 Crear `apps/web/src/main.tsx` con `QueryClientProvider` y `RouterProvider`
  - [ ] 10.3 Crear `apps/web/src/router.tsx` con rutas `/login`, `/register`, `/notes`, `/notes/:id` y layout protegido
  - [ ] 10.4 Crear `apps/web/src/lib/apiClient.ts` con fetch wrapper que añada Bearer token, detecte 401, serialice refresh concurrentes y reintente la petición original
  - [ ] 10.5 Crear `apps/web/src/lib/queryKeys.ts` con factory de claves para TanStack Query (notes, tags, user)

- [ ] 11. Autenticación en el frontend
  **Covers:** Requirements 1, 2 | Design: Flujo de autenticación (frontend)
  - [ ] 11.1 Crear `apps/web/src/features/auth/hooks/useAuth.ts` con contexto de autenticación (user, login, register, logout, estado de carga)
  - [ ] 11.2 Crear página de registro (`/register`) con formulario (email, password), validación con esquemas compartidos, errores por campo
  - [ ] 11.3 Crear página de login (`/login`) con formulario, error genérico en fallo, redirección a `/notes` en éxito
  - [ ] 11.4 Implementar recuperación de sesión al cargar la app: llamar `/auth/refresh` y si hay cookie válida, obtener usuario con GET /me
  - [ ] 11.5 Implementar guard de rutas protegidas que redirija a `/login` si no hay sesión

- [ ] 12. Layout y navegación
  **Covers:** Requirement 9.1, 9.2 | Design: Frontend (AppLayout, Sidebar)
  - [ ] 12.1 Crear componente `AppLayout` con tres zonas (sidebar, listado, editor) en CSS Grid/Flexbox, colapsando a pila en pantallas < 768px
  - [ ] 12.2 Crear componente `Sidebar` con navegación entre vistas (Activas, Archivadas, Papelera), lista de etiquetas y botón de nueva nota
  - [ ] 12.3 Implementar navegación entre zonas en móvil (listado al seleccionar vista, editor al seleccionar nota, botón volver)

- [ ] 13. Listado de notas
  **Covers:** Requirement 5 | Design: Frontend (NoteList)
  - [ ] 13.1 Crear componente `NoteList` con `useInfiniteQuery` que consuma GET /notes con paginación por cursor y scroll infinito
  - [ ] 13.2 Crear componente `NoteListItem` mostrando título (derivado si vacío), extracto, etiquetas con color y fecha relativa
  - [ ] 13.3 Implementar indicador de notas fijadas al inicio del listado
  - [ ] 13.4 Implementar estado vacío con acción directa para crear primera nota
  - [ ] 13.5 Conectar selección de nota con navegación a `/notes/:id`

- [ ] 14. Editor de notas con autoguardado
  **Covers:** Requirement 4 | Design: Frontend (NoteEditor, useAutosave, MarkdownPreview, SaveStatus)
  - [ ] 14.1 Crear componente `NoteEditor` con textarea para Markdown y carga de nota por id
  - [ ] 14.2 Implementar hook `useAutosave` con debounce 800 ms, mutación TanStack Query, retroceso exponencial en error, conservación de contenido local
  - [ ] 14.3 Crear componente `SaveStatus` como región `aria-live="polite"` con estados guardando/guardado/error
  - [ ] 14.4 Crear componente `MarkdownPreview` usando `marked` + `DOMPurify.sanitize` para vista previa segura
  - [ ] 14.5 Implementar toggle entre edición y vista previa (o vista dividida en pantalla ancha)
  - [ ] 14.6 Implementar fijado/desfijado de nota desde el editor (PATCH isPinned)

- [ ] 15. Etiquetas en el frontend
  **Covers:** Requirement 6 | Design: Frontend (TagPicker, Sidebar)
  - [ ] 15.1 Crear componente `TagPicker` para asignar/quitar etiquetas a una nota (PUT /notes/:id/tags), con creación al vuelo
  - [ ] 15.2 Implementar listado de etiquetas en Sidebar con conteo y filtro al hacer clic
  - [ ] 15.3 Crear modal/formulario para gestionar etiquetas (crear, editar nombre/color, eliminar con confirmación)
  - [ ] 15.4 Conectar filtro por etiqueta con query param `tag` del listado

- [ ] 16. Búsqueda en el frontend
  **Covers:** Requirement 7 | Design: Frontend (SearchInput)
  - [ ] 16.1 Crear componente `SearchInput` con debounce 300 ms que actualice query param `q`
  - [ ] 16.2 Integrar búsqueda con listado: pasar `q` y `tag` como filtros acumulativos a la query de notas
  - [ ] 16.3 Mostrar estado diferenciado cuando búsqueda no tiene resultados vs. sin notas

- [ ] 17. Archivar, eliminar y papelera en el frontend
  **Covers:** Requirement 8 | Design: Frontend
  - [ ] 17.1 Implementar acciones de archivar/desarchivar nota desde editor y listado (POST /notes/:id/archive)
  - [ ] 17.2 Implementar eliminación de nota (DELETE /notes/:id) con confirmación
  - [ ] 17.3 Crear vista «Archivadas» (view=archived) y «Papelera» (view=trashed) reutilizando componente de listado
  - [ ] 17.4 Implementar restaurar desde papelera (POST /notes/:id/restore) y vaciar papelera (DELETE /notes/trash) con confirmación

- [ ] 18. Accesibilidad y responsive final
  **Covers:** Requirement 9 | Design: Frontend
  - [ ] 18.1 Asegurar foco visible y orden de tabulación coherente en todos los controles (sidebar, listado, editor, modales)
  - [ ] 18.2 Añadir nombres accesibles (aria-label, aria-labelledby) y asegurar contraste WCAG 2.1 AA
  - [ ] 18.3 Verificar que `SaveStatus` y notificaciones usen `aria-live` para anunciar cambios
  - [ ] 18.4 Probar y ajustar layout responsive: tres zonas en escritorio, pila con navegación en móvil

## Notes

- Las waves del grafo de dependencias indican qué tareas pueden ejecutarse en paralelo dentro de cada ola.
- Los tests de integración del backend (tareas 4.8, 5.7, 6.6, 7.5, 8.4) requieren el servicio `db-test` de Docker Compose corriendo.
- Si TypeScript 7 causa fricción con drizzle-kit o plugins de Vite, fijar `typescript@5.9.x` según lo indicado en el diseño.
- La ruta `DELETE /notes/trash` debe declararse antes que `DELETE /notes/:id` en el router para evitar que Express interprete "trash" como un `:id`.
