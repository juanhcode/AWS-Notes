// apps/api/src/db/client.test.ts
//
// Estas pruebas no requieren un Postgres real: solo verifican que el módulo
// se puede importar (confirmando que `new Pool(...)` es perezoso) y que el
// pool queda configurado con los valores de `env`. Las pruebas de
// integración contra una base de datos real llegan más adelante (ver Notes
// en tasks.md, requieren el servicio `db-test` de Docker Compose).
import { describe, expect, it } from 'vitest';
import { closeDb, db, pool } from './client.js';
import { env } from '../env.js';

describe('db/client', () => {
  it('exporta un pool de pg configurado con los valores de env, sin conectarse', () => {
    // pg expone las opciones normalizadas en `pool.options`.
    expect(pool.options.host).toBe(env.DB_HOST);
    expect(pool.options.port).toBe(env.DB_PORT);
    expect(pool.options.database).toBe(env.DB_NAME);
    expect(pool.options.user).toBe(env.DB_USER);
    expect(pool.options.password).toBe(env.DB_PASSWORD);
  });

  it('no abre ninguna conexión al importarse el módulo', () => {
    // `waitingCount`/`totalCount` en 0 confirma que no se ha creado ni
    // solicitado ningún cliente del pool solo por importar el módulo.
    expect(pool.totalCount).toBe(0);
    expect(pool.idleCount).toBe(0);
  });

  it('exporta una instancia de Drizzle con la API relacional del esquema', () => {
    expect(db).toBeDefined();
    expect(db.query.notes).toBeDefined();
    expect(db.query.users).toBeDefined();
    expect(db.query.tags).toBeDefined();
  });

  it('closeDb cierra el pool sin lanzar', async () => {
    await expect(closeDb()).resolves.toBeUndefined();
  });
});
