// apps/api/src/lib/tokens.ts
//
// Funciones para generar y verificar tokens de autenticación (tarea 4.1).
// - Access token: JWT con vida de 15 minutos, firmado con JWT_SECRET
// - Refresh token: 256 bits de entropía criptográfica, se almacena como SHA-256
//
// El access token se envía en el cuerpo de la respuesta y el cliente lo guarda
// en memoria; el refresh token va en una cookie httpOnly y nunca llega al JS
// del cliente.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../env.js';

/**
 * Payload del access token JWT. Solo lleva el `userId` porque es de vida
 * corta (15 min) y se renueva con frecuencia; meter más datos forzaría
 * invalidar todos los tokens al cambiar el perfil del usuario.
 */
export type AccessTokenPayload = {
  userId: string;
};

/**
 * Genera un access token JWT válido por 15 minutos. Firmado con el secreto
 * `JWT_SECRET` del entorno (Req 10.3).
 */
export function generateAccessToken(userId: string): string {
  const payload: AccessTokenPayload = { userId };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '15m' });
}

/**
 * Verifica un access token JWT y devuelve el payload decodificado. Lanza si
 * la firma es inválida o el token ha expirado.
 *
 * @throws {jwt.JsonWebTokenError} si la firma no coincide
 * @throws {jwt.TokenExpiredError} si el token ha caducado
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
}

/**
 * Genera un refresh token de 256 bits de entropía criptográfica (32 bytes en
 * base64url). Este token se guarda en la base de datos como hash SHA-256, no
 * en texto plano, por la misma razón que las contraseñas: si se filtra la BD,
 * los tokens no son reutilizables.
 *
 * @returns El token en texto plano (para enviarlo en la cookie)
 */
export function generateRefreshToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Calcula el hash SHA-256 de un refresh token. La base de datos almacena este
 * hash en lugar del token en texto plano.
 */
export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
