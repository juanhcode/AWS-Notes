// apps/api/src/modules/auth/auth.service.test.ts
//
// Pruebas unitarias del servicio de autenticación. Verifican la lógica de
// negocio sin levantar el servidor HTTP.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import argon2 from 'argon2';
import { db } from '../../db/client.js';
import { users, refreshTokens } from '../../db/schema.js';
import * as authService from './auth.service.js';
import * as authRepo from './auth.repository.js';
import { hashRefreshToken } from '../../lib/tokens.js';

describe('Auth Service', () => {
  afterEach(async () => {
    // Limpiar datos de prueba
    await db.delete(refreshTokens);
    await db.delete(users);
  });

  describe('register', () => {
    it('debe crear un usuario con contraseña hasheada con argon2', async () => {
      const result = await authService.register(
        'test@example.com',
        'password123',
        'Test User',
      );

      expect(result.user.email).toBe('test@example.com');
      expect(result.user.displayName).toBe('Test User');
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();

      // Verificar que la contraseña se guardó como hash
      const userInDb = await authRepo.findUserByEmail('test@example.com');
      expect(userInDb).toBeDefined();
      expect(userInDb!.passwordHash).not.toBe('password123');
      
      // Verificar que el hash es argon2
      const isValidHash = await argon2.verify(userInDb!.passwordHash, 'password123');
      expect(isValidHash).toBe(true);
    });

    it('debe insertar el refresh token hasheado en la BD', async () => {
      const result = await authService.register('test@example.com', 'password123');

      // Buscar el token en la BD por su hash
      const tokenHash = hashRefreshToken(result.refreshToken);
      const tokenInDb = await authRepo.findRefreshTokenByHash(tokenHash);

      expect(tokenInDb).toBeDefined();
      expect(tokenInDb!.userId).toBe(result.user.id);
      expect(tokenInDb!.tokenHash).toBe(tokenHash);
    });

    it('debe lanzar EmailTakenError si el email ya existe (error genérico)', async () => {
      await authService.register('duplicate@example.com', 'password123');

      await expect(
        authService.register('duplicate@example.com', 'different456'),
      ).rejects.toThrow(authService.EmailTakenError);
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await authService.register('login@example.com', 'password123');
    });

    it('debe autenticar con credenciales correctas', async () => {
      const result = await authService.login('login@example.com', 'password123');

      expect(result.user.email).toBe('login@example.com');
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('debe lanzar InvalidCredentialsError si el email no existe', async () => {
      await expect(
        authService.login('nonexistent@example.com', 'password123'),
      ).rejects.toThrow(authService.InvalidCredentialsError);
    });

    it('debe lanzar InvalidCredentialsError si la contraseña es incorrecta', async () => {
      await expect(
        authService.login('login@example.com', 'wrongpassword'),
      ).rejects.toThrow(authService.InvalidCredentialsError);
    });

    it('debe ser case-insensitive en el email', async () => {
      const result = await authService.login('LOGIN@EXAMPLE.COM', 'password123');
      expect(result.user.email).toBe('login@example.com');
    });
  });

  describe('refresh', () => {
    let userId: string;
    let refreshToken: string;

    beforeEach(async () => {
      const result = await authService.register('refresh@example.com', 'password123');
      userId = result.user.id;
      refreshToken = result.refreshToken;
    });

    it('debe renovar el access token con un refresh token válido', async () => {
      const result = await authService.refresh(refreshToken);

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user.id).toBe(userId);
    });

    it('debe revocar el token usado (rotación)', async () => {
      const result = await authService.refresh(refreshToken);

      // El token original debe quedar revocado
      const tokenHash = hashRefreshToken(refreshToken);
      const tokenInDb = await authRepo.findRefreshTokenByHashIncludingRevoked(tokenHash);
      expect(tokenInDb!.revokedAt).not.toBeNull();

      // Intentar usar el mismo token de nuevo debe fallar
      await expect(authService.refresh(refreshToken)).rejects.toThrow(
        authService.InvalidRefreshTokenError,
      );
    });

    it('debe emitir un nuevo token diferente (rotación)', async () => {
      const result = await authService.refresh(refreshToken);
      expect(result.refreshToken).not.toBe(refreshToken);
    });

    it('debe revocar TODOS los tokens del usuario al detectar reuso', async () => {
      // Hacer un refresh válido
      const firstResult = await authService.refresh(refreshToken);
      const newToken = firstResult.refreshToken;

      // Intentar reusar el token original (ya revocado): debe revocar todos
      await expect(authService.refresh(refreshToken)).rejects.toThrow(
        authService.InvalidRefreshTokenError,
      );

      // El nuevo token también debe quedar revocado
      await expect(authService.refresh(newToken)).rejects.toThrow(
        authService.InvalidRefreshTokenError,
      );
    });

    it('debe rechazar un token que no existe', async () => {
      await expect(authService.refresh('token-inventado')).rejects.toThrow(
        authService.InvalidRefreshTokenError,
      );
    });

    it('debe rechazar un token expirado', async () => {
      // Insertar un token expirado
      const expiredToken = 'expired-token';
      const tokenHash = hashRefreshToken(expiredToken);
      const expiredDate = new Date(Date.now() - 1000);

      await authRepo.insertRefreshToken(userId, tokenHash, expiredDate);

      await expect(authService.refresh(expiredToken)).rejects.toThrow(
        authService.InvalidRefreshTokenError,
      );
    });
  });

  describe('logout', () => {
    let refreshToken: string;

    beforeEach(async () => {
      const result = await authService.register('logout@example.com', 'password123');
      refreshToken = result.refreshToken;
    });

    it('debe revocar el refresh token', async () => {
      await authService.logout(refreshToken);

      // El token debe quedar revocado
      const tokenHash = hashRefreshToken(refreshToken);
      const tokenInDb = await authRepo.findRefreshTokenByHash(tokenHash);
      expect(tokenInDb).toBeNull(); // findRefreshTokenByHash excluye revocados
    });

    it('debe ser idempotente (llamar logout dos veces no falla)', async () => {
      await authService.logout(refreshToken);
      await expect(authService.logout(refreshToken)).resolves.not.toThrow();
    });
  });
});
