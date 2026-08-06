import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // `src/env.ts` valida `process.env` en el momento de importarse (falla
    // rápido en arranque real, Req 10.3). Estos valores dummy solo evitan que
    // esa validación falle al cargar el módulo durante las pruebas; las
    // pruebas de `parseEnv` en sí usan sus propios objetos de entrada.
    env: {
      DB_HOST: 'localhost',
      DB_PORT: '5433', // puerto de db-test en docker-compose
      DB_NAME: 'notas_test',
      DB_USER: 'notas_test',
      DB_PASSWORD: 'notas_test_pass',
      JWT_SECRET: 'test-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
      CORS_ORIGIN: 'http://localhost:5173',
      NODE_ENV: 'test',
    },
  },
});
