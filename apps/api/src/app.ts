// apps/api/src/app.ts
//
// Construcción de la app Express (tarea 3.6), separada de `index.ts` (tarea
// 3.7) para que sea testeable con Supertest sin levantar un servidor real ni
// conectar a la base de datos.
//
// `createApp()` es una factoría en vez de una instancia compartida: cada
// llamada devuelve una app Express nueva, así los tests de integración de los
// módulos siguientes (auth, notes, tags -- tareas 4.8, 5.7, 6.6...) pueden
// crear una app por test/archivo sin compartir estado mutable entre ellos.
//
// Orden de middleware, según la sección "Architecture" del diseño
// (`MW[helmet, cors, rateLimit, requireAuth] --> RT[Routes]`):
//   1. helmet          -- cabeceras de seguridad
//   2. cors            -- origen del frontend con credentials
//   3. express.json()  -- parseo del cuerpo JSON
//   4. (rutas de los módulos, montadas aquí en tareas futuras)
//   5. errorHandler    -- SIEMPRE el último, según "Error Handling"
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './env.js';
import { errorHandler } from './middleware/errorHandler.js';

/**
 * Crea una instancia nueva de la app Express con el middleware base del
 * diseño ya montado. Las rutas de cada módulo de dominio se añaden aquí en
 * tareas futuras (4.6, 5.5, 6.4...), siempre antes de `errorHandler`.
 */
export function createApp(): Express {
  const app = express();

  // Cabeceras de seguridad. Los valores por defecto de helmet ya son
  // razonablemente restrictivos (CSP sin `unsafe-inline`), suficiente para
  // el alcance de este MVP sin una política a medida.
  app.use(helmet());

  // CORS limitado al origen del frontend, con credentials para que el
  // navegador envíe la cookie httpOnly del refresh token.
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));

  app.use(express.json());

  // Las rutas de los módulos (auth, notes, tags) se montan aquí en tareas
  // futuras, siempre antes de errorHandler.

  // Debe ser el último middleware: traduce cualquier error de dominio (o no)
  // a la respuesta JSON `{error: {code, message, details?}}`.
  app.use(errorHandler);

  return app;
}
