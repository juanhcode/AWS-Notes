// apps/api/src/db/client.ts
//
// Punto único de conexión a PostgreSQL (Requisito 10.2). El resto de la
// aplicación (repositorios, tests de integración) importa `db` desde aquí en
// lugar de crear su propio `Pool`, para que solo exista una fuente de
// conexiones y un único lugar donde cerrarlas ordenadamente al apagar el
// proceso.
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from '../env.js';
import * as schema from './schema.js';

// `new Pool(...)` no abre ninguna conexión de inmediato: `pg` las crea de
// forma perezosa contra la primera consulta que se ejecute. Esto permite
// importar este módulo (y por tanto `env.ts`) en pruebas sin necesitar un
// Postgres real en marcha, siempre que no se llegue a ejecutar una consulta.
export const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
});

// `schema` se pasa para habilitar la API relacional de Drizzle
// (`db.query.notes.findFirst(...)`, etc.) usada en los repositorios.
export const db = drizzle(pool, { schema });

/**
 * Cierra el pool de conexiones. Se usa al apagar el servidor (`index.ts`) y
 * en los tests de integración para no dejar conexiones abiertas colgando el
 * proceso de Vitest.
 */
export async function closeDb(): Promise<void> {
  await pool.end();
}
