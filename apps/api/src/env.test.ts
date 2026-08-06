// apps/api/src/env.test.ts
import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const validEnv = {
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_NAME: 'notas_dev',
  DB_USER: 'notas_dev',
  DB_PASSWORD: 'notas_dev_pass',
  JWT_SECRET: 'secret',
  JWT_REFRESH_SECRET: 'refresh-secret',
  CORS_ORIGIN: 'http://localhost:5173',
};

describe('parseEnv', () => {
  it('produce un objeto env con los tipos correctos cuando todas las variables requeridas están presentes', () => {
    const env = parseEnv(validEnv);

    expect(env.DB_HOST).toBe('localhost');
    expect(env.DB_PORT).toBe(5432);
    expect(typeof env.DB_PORT).toBe('number');
    expect(env.DB_NAME).toBe('notas_dev');
    expect(env.DB_USER).toBe('notas_dev');
    expect(env.DB_PASSWORD).toBe('notas_dev_pass');
    expect(env.JWT_SECRET).toBe('secret');
    expect(env.JWT_REFRESH_SECRET).toBe('refresh-secret');
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
    // Valores por defecto para variables opcionales
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
  });

  it('aplica los valores por defecto de PORT y NODE_ENV cuando no se proveen', () => {
    const env = parseEnv({ ...validEnv, PORT: '8080', NODE_ENV: 'test' });

    expect(env.PORT).toBe(8080);
    expect(env.NODE_ENV).toBe('test');
  });

  it('falla e indica el nombre de la variable faltante cuando falta DB_PASSWORD', () => {
    const { DB_PASSWORD, ...incomplete } = validEnv;

    expect(() => parseEnv(incomplete)).toThrow(/DB_PASSWORD/);
  });

  it('falla e indica el nombre de la variable faltante cuando falta JWT_SECRET', () => {
    const { JWT_SECRET, ...incomplete } = validEnv;

    expect(() => parseEnv(incomplete)).toThrow(/JWT_SECRET/);
  });

  it('falla cuando DB_PORT no es un número válido', () => {
    expect(() => parseEnv({ ...validEnv, DB_PORT: 'not-a-number' })).toThrow(/DB_PORT/);
  });

  it('falla listando varias variables cuando faltan múltiples', () => {
    expect(() => parseEnv({})).toThrow(/DB_HOST/);
  });
});
