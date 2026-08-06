// apps/api/src/modules/auth/auth.routes.ts
//
// Rutas de autenticación (tarea 4.6): /auth/register, /auth/login,
// /auth/refresh, /auth/logout y /me, con rate limit de 5 intentos cada 15
// minutos por IP en las rutas críticas de autenticación (Req 1.5).
//
// El diseño indica que la ruta DELETE /notes/trash debe ir antes que DELETE
// /notes/:id para evitar que Express interprete "trash" como un :id. Aquí no
// hay conflicto similar, pero es importante recordarlo para el módulo de
// notas.

import { Router, type IRouter } from 'express';
import rateLimit from 'express-rate-limit';
import { registerSchema, loginSchema } from '@notas/shared';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import * as authController from './auth.controller.js';

const router: IRouter = Router();

/**
 * Rate limiter para rutas de autenticación (Req 1.5): máximo 5 intentos cada
 * 15 minutos por dirección IP. Se aplica a register, login y refresh porque
 * son vectores de ataque (fuerza bruta, enumeración de cuentas). Logout no lo
 * necesita porque requiere un refresh token válido.
 *
 * `standardHeaders: true` envía los encabezados RateLimit-* estándar.
 * `legacyHeaders: false` deshabilita X-RateLimit-* obsoletos.
 * `message` personalizado con código de error coherente con `lib/errors.ts`.
 *
 * En entorno de test se deshabilita para no interferir con las pruebas de
 * integración.
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 5, // 5 intentos por ventana
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test', // Deshabilitar en tests
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Demasiados intentos de autenticación. Inténtalo de nuevo en 15 minutos.',
    },
  },
});

/**
 * POST /auth/register
 * Crea una cuenta nueva. Valida con `registerSchema` (email formato válido,
 * contraseña ≥8 caracteres). Responde 201 con usuario + access token, y
 * emite refresh token en cookie httpOnly (Req 1.1, 1.3, 1.4).
 *
 * Rate limit activo: 5 intentos cada 15 min (Req 1.5).
 */
router.post(
  '/register',
  authRateLimiter,
  validate(registerSchema),
  authController.register,
);

/**
 * POST /auth/login
 * Autentica usuario existente. Valida con `loginSchema`. Responde 200 con
 * usuario + access token (15 min vigencia), y emite refresh token en cookie
 * (7 días, httpOnly, Secure en producción, SameSite=Strict) (Req 2.1, 2.2).
 *
 * Rate limit activo: 5 intentos cada 15 min.
 */
router.post(
  '/login',
  authRateLimiter,
  validate(loginSchema),
  authController.login,
);

/**
 * POST /auth/refresh
 * Renueva el access token usando el refresh token de la cookie. Implementa
 * rotación: revoca el token usado y emite uno nuevo (Req 2.3). Si se detecta
 * reuso (token ya revocado), revoca todos los tokens del usuario.
 *
 * Rate limit activo: aunque es menos común abusar de refresh, se protege
 * igual por si un atacante intenta adivinar refresh tokens.
 */
router.post('/refresh', authRateLimiter, authController.refresh);

/**
 * POST /auth/logout
 * Revoca el refresh token de la cookie y limpia la cookie en el cliente (Req
 * 2.4). No requiere rate limit porque ya necesita un token válido.
 */
router.post('/logout', authController.logout);

export default router;
