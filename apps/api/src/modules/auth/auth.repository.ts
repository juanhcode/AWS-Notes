// apps/api/src/modules/auth/auth.repository.ts
//
// Operaciones sobre las tablas `users` y `refresh_tokens` (tarea 4.2). Toda
// la lógica de acceso a datos de autenticación vive aquí; los servicios no
// tocan Drizzle directamente.
//
// A diferencia del resto de repositorios del dominio (notes, tags) que filtran
// por `user_id` en cada consulta, aquí las funciones de `users` NO filtran por
// usuario: el registro y login deben poder buscar cualquier email y verificar
// si ya existe.
import { eq, and, isNull, lt, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { users, refreshTokens } from '../../db/schema.js';

/**
 * Forma de un usuario recién creado o recién encontrado. No incluye
 * `passwordHash` porque nunca debe salir de este repositorio.
 */
export type UserRow = {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Forma de un refresh token en la BD. La tabla guarda el hash, no el token
 * en texto plano.
 */
export type RefreshTokenRow = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

/**
 * Crea un usuario nuevo con el hash de contraseña ya calculado. Devuelve el
 * usuario insertado sin el hash.
 *
 * Si el email ya existe, Postgres lanzará un error de unicidad en el índice
 * `users_email_lower_key`; el servicio (tarea 4.3) lo detectará y responderá
 * con un error genérico según Req 1.2.
 */
export async function createUser(
  email: string,
  passwordHash: string,
  displayName?: string,
): Promise<UserRow> {
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash, displayName: displayName ?? null })
    .returning({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    });
  return user;
}

/**
 * Busca un usuario por email (case-insensitive, igual que el índice único).
 * Devuelve `null` si no existe. El hash de contraseña SÍ se incluye aquí
 * porque el servicio de login lo necesita para verificar con argon2.
 */
export async function findUserByEmail(
  email: string,
): Promise<(UserRow & { passwordHash: string }) | null> {
  const user = await db.query.users.findFirst({
    where: sql`lower(${users.email}) = lower(${email})`,
  });
  return user ?? null;
}

/**
 * Busca un usuario por id. Devuelve `null` si no existe. Se usa en GET /me
 * (tarea 4.5) para obtener el perfil del usuario autenticado.
 */
export async function findUserById(id: string): Promise<UserRow | null> {
  const user = await db.query.users.findFirst({
    where: eq(users.id, id),
    columns: {
      id: true,
      email: true,
      displayName: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return user ?? null;
}

/**
 * Inserta un refresh token en la base de datos. El `tokenHash` es el SHA-256
 * del token en texto plano, no el token mismo (ver `lib/tokens.ts`).
 */
export async function insertRefreshToken(
  userId: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<RefreshTokenRow> {
  const [token] = await db
    .insert(refreshTokens)
    .values({ userId, tokenHash, expiresAt })
    .returning();
  return token;
}

/**
 * Busca un refresh token por su hash. Devuelve `null` si no existe o si fue
 * revocado (para el servicio, un token revocado es como si no existiera).
 */
export async function findRefreshTokenByHash(
  tokenHash: string,
): Promise<RefreshTokenRow | null> {
  const token = await db.query.refreshTokens.findFirst({
    where: and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)),
  });
  return token ?? null;
}

/**
 * Revoca un único refresh token por su hash, marcando `revoked_at` con la
 * fecha actual. Se usa en el logout (Req 2.4) y en la rotación del refresh
 * (Req 2.3).
 */
export async function revokeRefreshToken(tokenHash: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

/**
 * Revoca TODOS los refresh tokens de un usuario (pone `revoked_at` en los
 * que aún no la tienen). Se usa en la detección de reuso de tokens (Req 2.3):
 * si llega un refresh con un token ya revocado, es señal de robo y se cierra
 * toda la sesión del usuario.
 */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

/**
 * Busca un refresh token por su hash SIN filtrar por revocación. Se usa en la
 * detección de reuso: si el token está revocado, se revocan todos los del
 * usuario.
 */
export async function findRefreshTokenByHashIncludingRevoked(
  tokenHash: string,
): Promise<RefreshTokenRow | null> {
  const token = await db.query.refreshTokens.findFirst({
    where: eq(refreshTokens.tokenHash, tokenHash),
  });
  return token ?? null;
}

/**
 * Purga refresh tokens expirados de la base de datos. Se puede ejecutar
 * periódicamente desde una tarea programada (fuera del alcance del MVP, pero
 * la función ya queda lista).
 */
export async function deleteExpiredRefreshTokens(): Promise<void> {
  await db.delete(refreshTokens).where(lt(refreshTokens.expiresAt, new Date()));
}
