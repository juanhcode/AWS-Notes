// apps/api/src/index.ts
//
// Punto de entrada del proceso (tarea 3.7). Referenciado por los scripts
// `dev` (tsx watch) y `start` (node dist/index.js) de package.json.
//
// Orden de arranque:
//   1. Importar `env` -- valida las variables de entorno al cargar el módulo
//      (Requisito 10.3): si falta alguna, `parseEnv()` lanza y el proceso
//      falla de inmediato, antes de tocar la base de datos o crear la app.
//   2. Verificar que la base de datos es alcanzable con una consulta trivial
//      antes de aceptar tráfico: no tiene sentido levantar un servidor HTTP
//      que no puede atender ninguna petición real.
//   3. Crear la app (`createApp()`, tarea 3.6) y ponerla a escuchar en
//      `env.PORT`.
//   4. Registrar apagado ordenado en SIGTERM/SIGINT: dejar de aceptar
//      conexiones nuevas y cerrar el pool de Postgres antes de salir.
import { env } from './env.js';
import { pool, closeDb } from './db/client.js';
import { createApp } from './app.js';

/**
 * Comprueba la conectividad con Postgres ejecutando una consulta mínima.
 * Se extrae como función independiente (recibe el pool por parámetro) para
 * poder probarla de forma aislada con un pool simulado, sin necesitar un
 * Postgres real.
 */
export async function checkDbConnection(dbPool: Pick<typeof pool, 'query'>): Promise<void> {
  await dbPool.query('SELECT 1');
}

async function main(): Promise<void> {
  try {
    await checkDbConnection(pool);
  } catch (err) {
    console.error('No se pudo conectar a la base de datos al arrancar el servidor:', err);
    process.exit(1);
    return;
  }

  const app = await createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`Servidor escuchando en http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`Señal ${signal} recibida, apagando el servidor...`);
    server.close(() => {
      closeDb()
        .then(() => {
          process.exit(0);
        })
        .catch((err) => {
          console.error('Error al cerrar la conexión con la base de datos:', err);
          process.exit(1);
        });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Error inesperado al arrancar el servidor:', err);
  process.exit(1);
});
