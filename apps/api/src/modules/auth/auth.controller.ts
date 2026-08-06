// apps/api/src/modules/auth/auth.controller.ts
//
// Controladores HTTP de autenticación (tarea 4.5): validación Zod y
// respuestas para register, login, refresh, logout y GET /me.
//
// Los controladores no llevan lógica de negocio: solo validan entradas con
// Zod, llaman al servicio, y dan forma a la respuesta. Express 5 propaga
// errores de promesas rechazadas al `errorHandler` sin necesidad de
// `asyncHandler`.
import type { Request, Response } from 'express';
import { z } from 'zod';
import * as authService from './auth.service.js';
import * as authRepo from './auth.repository.js';

/**
 * POST /auth/register
 * Crea una cuenta nueva y devuelve el usuario + access token. El refresh
 * token va en la cookie `refreshToken` (se configura en `auth.routes.ts`).
 */
export async function register(req: Request, res: Response): Promise<void> {
  // La validación Zod ya ocurrió en el middleware `validate` montado en la
  // ruta (tarea 4.6), así que `req.body` es de tipo `RegisterInput` seguro.
  const { email, password, displayName } = req.body as {
    email: string;
    password: string;
    displayName?: string;
  };

  const result = await authService.register(email, password, displayName);

  // Cookie httpOnly con el refresh token (configuración según diseño:
  // httpOnly, Secure, SameSite=Strict, path=/api/auth).
  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
  });

  res.status(201).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

/**
 * POST /auth/login
 * Autentica un usuario existente y devuelve usuario + access token. El
 * refresh token va en la cookie.
 */
export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as { email: string; password: string };

  const result = await authService.login(email, password);

  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    user: result.user,
    accessToken: result.accessToken,
  });
}

/**
 * POST /auth/refresh
 * Renueva el access token usando el refresh token de la cookie. Implementa
 * rotación: revoca el token usado y emite uno nuevo (Req 2.3).
 */
export async function refresh(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies.refreshToken as string | undefined;
  if (!refreshToken) {
    throw new authService.InvalidRefreshTokenError();
  }

  const result = await authService.refresh(refreshToken);

  // Cookie rotada: el anterior queda revocado, este es el nuevo.
  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json({
    accessToken: result.accessToken,
  });
}

/**
 * POST /auth/logout
 * Revoca el refresh token de la cookie y limpia la cookie en el cliente (Req
 * 2.4).
 */
export async function logout(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies.refreshToken as string | undefined;
  if (refreshToken) {
    await authService.logout(refreshToken);
  }

  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.status(204).send();
}

/**
 * GET /me
 * Devuelve el perfil del usuario autenticado. El `userId` viene de
 * `req.userId` inyectado por `requireAuth` (tarea 4.4).
 */
export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await authRepo.findUserById(req.userId!);
  if (!user) {
    // El usuario fue eliminado mientras su token seguía vivo. Improbable en
    // este MVP, pero conviene manejarlo.
    throw new authService.InvalidRefreshTokenError();
  }

  res.status(200).json({ user });
}
