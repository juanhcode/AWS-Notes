// apps/api/src/env.ts
//
// Validación de variables de entorno con Zod (Requisito 10.3): si falta o es
// inválida alguna variable requerida, el arranque del backend debe fallar de
// inmediato con un mensaje que indique cuál es.
import { z } from 'zod';

// En desarrollo local carga `.env` con la API nativa de Node (sin dependencia
// extra). Si el archivo no existe (CI, producción con variables inyectadas
// por el entorno) no es un error: simplemente se sigue con `process.env` tal
// cual esté.
try {
  process.loadEnvFile();
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
    throw err;
  }
}

const envSchema = z.object({
  DB_HOST: z.string().min(1, 'DB_HOST no puede estar vacío'),
  DB_PORT: z.coerce.number().int().positive('DB_PORT debe ser un número de puerto válido'),
  DB_NAME: z.string().min(1, 'DB_NAME no puede estar vacío'),
  DB_USER: z.string().min(1, 'DB_USER no puede estar vacío'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD no puede estar vacío'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET no puede estar vacío'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET no puede estar vacío'),
  CORS_ORIGIN: z.string().min(1, 'CORS_ORIGIN no puede estar vacío'),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Valida `source` (por defecto `process.env`) contra el esquema de entorno.
 * Lanza un `Error` con el nombre de cada variable faltante o inválida si la
 * validación falla; nunca devuelve un valor a medio validar.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(desconocida)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Faltan variables de entorno requeridas o son inválidas -> ${details}`);
  }
  return result.data;
}

export const env = parseEnv();
