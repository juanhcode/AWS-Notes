// apps/api/src/lib/tokens.test.ts
//
// Pruebas para generación y verificación de tokens (tarea 4.1).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  type AccessTokenPayload,
} from './tokens.js';
import { env } from '../env.js';

describe('tokens', () => {
  describe('generateAccessToken', () => {
    it('should generate a valid JWT with userId in payload', () => {
      const userId = crypto.randomUUID();
      const token = generateAccessToken(userId);

      expect(token).toBeTypeOf('string');
      expect(token.split('.')).toHaveLength(3); // JWT tiene 3 partes

      const decoded = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
      expect(decoded.userId).toBe(userId);
    });

    it('should generate token with 15 minute expiration', () => {
      const userId = crypto.randomUUID();
      const token = generateAccessToken(userId);

      const decoded = jwt.decode(token) as jwt.JwtPayload;
      expect(decoded.exp).toBeDefined();
      expect(decoded.iat).toBeDefined();

      // exp - iat debe ser 15 minutos (900 segundos)
      const lifespan = decoded.exp! - decoded.iat!;
      expect(lifespan).toBe(900);
    });

    it('should generate tokens with unique issued-at timestamps', async () => {
      const userId = crypto.randomUUID();
      const token1 = generateAccessToken(userId);
      
      // Esperar 1 segundo para asegurar que iat sea diferente
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const token2 = generateAccessToken(userId);

      // Tokens generados en distintos momentos deben tener iat diferente
      const decoded1 = jwt.decode(token1) as jwt.JwtPayload;
      const decoded2 = jwt.decode(token2) as jwt.JwtPayload;
      
      expect(decoded1.iat).toBeDefined();
      expect(decoded2.iat).toBeDefined();
      expect(decoded2.iat).toBeGreaterThan(decoded1.iat!);
    });

    it('should use JWT_SECRET from environment', () => {
      const userId = crypto.randomUUID();
      const token = generateAccessToken(userId);

      // Si verificamos con el secreto correcto debe funcionar
      expect(() => jwt.verify(token, env.JWT_SECRET)).not.toThrow();

      // Si verificamos con un secreto incorrecto debe fallar
      expect(() => jwt.verify(token, 'wrong-secret')).toThrow();
    });
  });

  describe('verifyAccessToken', () => {
    it('should verify and decode a valid token', () => {
      const userId = crypto.randomUUID();
      const token = generateAccessToken(userId);

      const payload = verifyAccessToken(token);

      expect(payload.userId).toBe(userId);
    });

    it('should throw on invalid signature', () => {
      const userId = crypto.randomUUID();
      const token = jwt.sign({ userId }, 'wrong-secret', { expiresIn: '15m' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.JsonWebTokenError);
    });

    it('should throw on expired token', () => {
      const userId = crypto.randomUUID();
      // Token expirado (hace 1 segundo)
      const token = jwt.sign({ userId }, env.JWT_SECRET, { expiresIn: '-1s' });

      expect(() => verifyAccessToken(token)).toThrow(jwt.TokenExpiredError);
    });

    it('should throw on malformed token', () => {
      expect(() => verifyAccessToken('not-a-jwt')).toThrow();
      expect(() => verifyAccessToken('')).toThrow();
      expect(() => verifyAccessToken('a.b.c')).toThrow();
    });

    it('should return payload matching AccessTokenPayload type', () => {
      const userId = crypto.randomUUID();
      const token = generateAccessToken(userId);

      const payload = verifyAccessToken(token);

      // Verificar que tiene la estructura correcta
      expect(payload).toHaveProperty('userId');
      expect(typeof payload.userId).toBe('string');
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a token with 256 bits of entropy (32 bytes)', () => {
      const token = generateRefreshToken();

      // base64url de 32 bytes produce ~43 caracteres
      // (32 bytes * 8 bits/byte = 256 bits)
      expect(token).toBeTypeOf('string');
      expect(token.length).toBeGreaterThanOrEqual(43);
    });

    it('should generate URL-safe tokens (base64url)', () => {
      const token = generateRefreshToken();

      // base64url no contiene +, /, ni =
      expect(token).not.toMatch(/[+/=]/);
      // Solo debe contener caracteres alfanuméricos, - y _
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it('should generate unique tokens on each call', () => {
      const tokens = new Set<string>();
      const iterations = 100;

      for (let i = 0; i < iterations; i++) {
        tokens.add(generateRefreshToken());
      }

      // Todos los tokens deben ser únicos
      expect(tokens.size).toBe(iterations);
    });

    it('should generate cryptographically random tokens', () => {
      const token1 = generateRefreshToken();
      const token2 = generateRefreshToken();

      // Dos tokens consecutivos no deben tener prefijos comunes largos
      let commonPrefixLength = 0;
      for (let i = 0; i < Math.min(token1.length, token2.length); i++) {
        if (token1[i] === token2[i]) {
          commonPrefixLength++;
        } else {
          break;
        }
      }

      // Es estadísticamente improbable tener más de 5 caracteres iguales al inicio
      expect(commonPrefixLength).toBeLessThan(5);
    });
  });

  describe('hashRefreshToken', () => {
    it('should hash a token using SHA-256', () => {
      const token = generateRefreshToken();
      const hash = hashRefreshToken(token);

      // SHA-256 produce 64 caracteres en hexadecimal (256 bits / 4 bits por hex)
      expect(hash).toBeTypeOf('string');
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should produce deterministic hashes', () => {
      const token = generateRefreshToken();
      const hash1 = hashRefreshToken(token);
      const hash2 = hashRefreshToken(token);

      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different tokens', () => {
      const token1 = generateRefreshToken();
      const token2 = generateRefreshToken();

      const hash1 = hashRefreshToken(token1);
      const hash2 = hashRefreshToken(token2);

      expect(hash1).not.toBe(hash2);
    });

    it('should be irreversible (one-way function)', () => {
      const token = 'my-secret-refresh-token';
      const hash = hashRefreshToken(token);

      // No debe ser posible derivar el token del hash
      expect(hash).not.toContain(token);
      expect(hash).not.toContain('secret');
      expect(hash).not.toContain('refresh');
    });

    it('should handle empty string', () => {
      const hash = hashRefreshToken('');

      // SHA-256 de string vacía es un hash válido
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should produce different hash for slightly different tokens', () => {
      const token1 = 'tokenABC';
      const token2 = 'tokenABD'; // Solo cambia el último carácter

      const hash1 = hashRefreshToken(token1);
      const hash2 = hashRefreshToken(token2);

      // Una pequeña diferencia en la entrada debe producir un hash completamente diferente
      expect(hash1).not.toBe(hash2);

      // Efecto avalancha: calcular cuántos caracteres difieren
      let diffCount = 0;
      for (let i = 0; i < 64; i++) {
        if (hash1[i] !== hash2[i]) diffCount++;
      }

      // Al menos la mitad de los caracteres deben diferir (propiedad del SHA-256)
      expect(diffCount).toBeGreaterThan(32);
    });
  });

  describe('Integration: full token flow', () => {
    it('should support full access token lifecycle', () => {
      const userId = crypto.randomUUID();

      // 1. Generar token
      const token = generateAccessToken(userId);
      expect(token).toBeDefined();

      // 2. Verificar token inmediatamente (debe funcionar)
      const payload = verifyAccessToken(token);
      expect(payload.userId).toBe(userId);

      // 3. El mismo token debe verificarse múltiples veces
      const payload2 = verifyAccessToken(token);
      expect(payload2.userId).toBe(userId);
    });

    it('should support full refresh token lifecycle', () => {
      // 1. Generar token en texto plano
      const plainToken = generateRefreshToken();
      expect(plainToken).toBeDefined();

      // 2. Hashear para almacenar en BD
      const hash = hashRefreshToken(plainToken);
      expect(hash).toBeDefined();

      // 3. Simular validación: el mismo token produce el mismo hash
      const hashFromClient = hashRefreshToken(plainToken);
      expect(hashFromClient).toBe(hash);

      // 4. Un token diferente NO produce el mismo hash
      const differentToken = generateRefreshToken();
      const differentHash = hashRefreshToken(differentToken);
      expect(differentHash).not.toBe(hash);
    });

    it('should demonstrate security: hashed refresh tokens are not reversible', () => {
      const plainToken = generateRefreshToken();
      const hash = hashRefreshToken(plainToken);

      // Si un atacante obtiene el hash de la BD, no puede regenerar el token
      // (no hay función inversa para SHA-256)
      expect(hash).not.toBe(plainToken);
      expect(hash.length).not.toBe(plainToken.length);

      // Intentar usar el hash como token no funcionaría porque produce un hash diferente
      const hashOfHash = hashRefreshToken(hash);
      expect(hashOfHash).not.toBe(hash);
    });
  });
});
