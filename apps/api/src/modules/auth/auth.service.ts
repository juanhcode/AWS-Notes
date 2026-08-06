// apps/api/src/modules/auth/auth.service.ts
//
// Lógica de negocio de autenticación (tarea 4.3): registro con hash argon2,
// login con verificación argon2, refresh con rotación y detección de reuso,
// y logout.
//
// Los errores son de dominio (`AppError` y subclases) y no respuestas HTTP:
// el controlador (tarea 4.5) es quien traduce estos errores a JSON con el
// middleware `errorHandler`.
import argon2 from 'argon2';
import { AppError } from '../../lib/errors.js';
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from '../../lib/tokens.js';
import * as authRepo from './auth.repository.js';

/**
 * `409 EMAIL_TAKEN` -- el correo ya está registrado. El mensaje es genérico a
 * propósito (Req 1.2): no confirmamos explícitamente que la cuenta existe, por
 * si esto se convierte en una superficie de enumeración de usuarios.
 */
export class EmailTakenError extends AppError {
  constructor() {
    super(
      'EMAIL_TAKEN',
      409,
      'No se puede completar el registro con los datos proporcionados',
    );
    this.name = 'EmailTakenError';
  }
}

/**
 * `401 INVALID_CREDENTIALS` -- login fallido, mensaje genérico (Req 2.2). No
 * distinguimos si el fallo fue en el email o en la contraseña, para dificultar
 * enumeración de cuentas.
 */
export class InvalidCredentialsError extends AppError {
  constructor() {
    super('INVALID_CREDENTIALS', 401, 'Credenciales incorrectas');
    this.name = 'InvalidCredentialsError';
  }
}

/**
 * `401 TOKEN_EXPIRED` -- el access token ha caducado. El frontend detecta este
 * código y dispara un refresh automático (Req 2.3).
 */
export class TokenExpiredError extends AppError {
  constructor() {
    super('TOKEN_EXPIRED', 401, 'El token de acceso ha expirado');
    this.name = 'TokenExpiredError';
  }
}

/**
 * `401 INVALID_REFRESH_TOKEN` -- el refresh token no existe, ya fue revocado o
 * expiró. El frontend debe redirigir al login.
 */
export class InvalidRefreshTokenError extends AppError {
  constructor() {
    super('INVALID_REFRESH_TOKEN', 401, 'El token de refresco es inválido o ha expirado');
    this.name = 'InvalidRefreshTokenError';
  }
}

/**
 * Resultado de registro y login: el usuario recién creado o autenticado, el
 * access token (para enviarlo en el cuerpo de la respuesta), y el refresh
 * token en texto plano (para ponerlo en la cookie httpOnly).
 */
export type AuthResult = {
  user: authRepo.UserRow;
  accessToken: string;
  refreshToken: string;
};

/**
 * Registra un usuario nuevo. Hashea la contraseña con argon2 usando los
 * parámetros por defecto de la librería (Requisito 1.4), genera tokens de
 * acceso y refresco, y los devuelve. Si el email ya existe, lanza
 * `EmailTakenError` con mensaje genérico (Req 1.2).
 */
export async function register(
  email: string,
  password: string,
  displayName?: string,
): Promise<AuthResult> {
  // Hash de contraseña con argon2id (el modo por defecto de la librería, el
  // más resistente a ataques de GPU).
  const passwordHash = await argon2.hash(password);

  let user: authRepo.UserRow;
  try {
    user = await authRepo.createUser(email, passwordHash, displayName);
  } catch (err) {
    // Si Postgres lanza error de unicidad en `users_email_lower_key`, es que
    // el email ya existe. Respondemos con un error genérico sin confirmar que
    // la cuenta existe (Req 1.2).
    // Drizzle envuelve los errores de pg, así que accedemos a la causa original
    const cause = (err as { cause?: { code?: string } }).cause;
    if (cause?.code === '23505') {
      throw new EmailTakenError();
    }
    throw err;
  }

  // Generar tokens: access (JWT 15 min) y refresh (256 bits, vida de 7 días).
  const accessToken = generateAccessToken(user.id);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 días

  await authRepo.insertRefreshToken(user.id, tokenHash, expiresAt);

  return { user, accessToken, refreshToken };
}

/**
 * Autentica un usuario con email y contraseña. Busca el usuario, verifica el
 * hash con argon2, y si coincide genera tokens. Si las credenciales son
 * incorrectas (email no existe o contraseña no coincide), lanza
 * `InvalidCredentialsError` con mensaje genérico (Req 2.2).
 */
export async function login(email: string, password: string): Promise<AuthResult> {
  // Buscar usuario por email (case-insensitive).
  const user = await authRepo.findUserByEmail(email);
  if (!user) {
    throw new InvalidCredentialsError();
  }

  // Verificar contraseña con argon2.
  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) {
    throw new InvalidCredentialsError();
  }

  // Generar tokens.
  const accessToken = generateAccessToken(user.id);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await authRepo.insertRefreshToken(user.id, tokenHash, expiresAt);

  // No devolvemos el passwordHash al controlador.
  const { passwordHash: _, ...userWithoutPassword } = user;
  return { user: userWithoutPassword, accessToken, refreshToken };
}

/**
 * Renueva el access token con un refresh token. Implementa rotación (Req 2.3):
 * revoca el token usado e inserta uno nuevo. Si el token ya está revocado, es
 * señal de que fue robado: se revocan TODOS los tokens del usuario y se lanza
 * error.
 */
export async function refresh(refreshToken: string): Promise<AuthResult> {
  const tokenHash = hashRefreshToken(refreshToken);

  // Buscar el token SIN filtrar por revocación, para detectar reuso.
  const token = await authRepo.findRefreshTokenByHashIncludingRevoked(tokenHash);
  if (!token) {
    throw new InvalidRefreshTokenError();
  }

  // Si el token ya fue revocado, alguien lo reusó: revocar todos y cerrar sesión.
  if (token.revokedAt) {
    await authRepo.revokeAllRefreshTokens(token.userId);
    throw new InvalidRefreshTokenError();
  }

  // Si el token expiró, rechazarlo.
  if (token.expiresAt < new Date()) {
    throw new InvalidRefreshTokenError();
  }

  // Token válido: revocar el actual e insertar uno nuevo (rotación).
  await authRepo.revokeRefreshToken(tokenHash);

  const user = await authRepo.findUserById(token.userId);
  if (!user) {
    // El usuario fue eliminado mientras su token seguía vivo. Improbable en
    // este MVP (no hay endpoint de borrar cuenta), pero conviene manejarlo.
    throw new InvalidRefreshTokenError();
  }

  const accessToken = generateAccessToken(user.id);
  const newRefreshToken = generateRefreshToken();
  const newTokenHash = hashRefreshToken(newRefreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await authRepo.insertRefreshToken(user.id, newTokenHash, expiresAt);

  return { user, accessToken, refreshToken: newRefreshToken };
}

/**
 * Cierra la sesión revocando el refresh token. Tras esto, el token no puede
 * usarse para renovar el access token (Req 2.4).
 */
export async function logout(refreshToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(refreshToken);
  await authRepo.revokeRefreshToken(tokenHash);
}
