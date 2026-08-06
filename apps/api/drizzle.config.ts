import { defineConfig } from 'drizzle-kit';

// drizzle-kit CLI carga automáticamente el archivo `.env` (vía dotenv) desde
// el directorio de trabajo antes de evaluar este archivo, por lo que no es
// necesario invocar dotenv aquí. Las variables se validan formalmente en
// `src/env.ts` (tarea 3.1); aquí solo se leen directamente de process.env
// para no crear una dependencia circular con el arranque de la app.
const {
  DB_HOST = 'localhost',
  DB_PORT = '5432',
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
} = process.env;

if (!DB_NAME || !DB_USER || !DB_PASSWORD) {
  throw new Error(
    'Faltan variables de entorno requeridas para drizzle-kit: DB_NAME, DB_USER y DB_PASSWORD deben estar definidas (ver .env.example).',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    host: DB_HOST,
    port: Number(DB_PORT),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    ssl: false,
  },
});
