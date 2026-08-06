// apps/api/src/db/seed.ts
//
// Script de seed para crear datos de ejemplo (Tarea 9.1): un usuario de
// prueba, notas con Markdown variado, etiquetas con colores y asociaciones.
// Se ejecuta con `npm run db:seed`.

// IMPORTANTE: Cargar .env ANTES de importar cualquier módulo que use env.ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '../../../..');

// Cargar el .env desde la raíz del monorepo ANTES de los imports que usan env
try {
  process.loadEnvFile(resolve(rootDir, '.env'));
} catch (err) {
  // Si no existe, intentar desde el directorio actual (por si se ejecuta desde otro lugar)
  try {
    process.loadEnvFile();
  } catch {
    console.warn('⚠️  No se pudo cargar .env, usando variables de entorno del sistema');
  }
}

// Ahora sí importar los módulos que dependen de env.ts
import argon2 from 'argon2';
import { db } from './client.js';
import { users, notes, tags, noteTags } from './schema.js';

/**
 * Crea datos de ejemplo en la base de datos:
 * - Usuario demo: demo@example.com / demo1234
 * - 5-10 notas con contenido Markdown variado (activas, archivadas, fijadas)
 * - 3-5 etiquetas con diferentes colores
 * - Asociaciones nota-etiqueta
 */
async function seed() {
  console.log('🌱 Iniciando seed de datos...');

  // 1. Crear usuario demo
  console.log('📝 Creando usuario demo...');
  const passwordHash = await argon2.hash('demo1234');
  
  const [demoUser] = await db
    .insert(users)
    .values({
      email: 'demo@example.com',
      passwordHash,
      displayName: 'Usuario Demo',
    })
    .returning();

  console.log(`✓ Usuario creado: ${demoUser.email} (${demoUser.id})`);

  // 2. Crear etiquetas
  console.log('🏷️  Creando etiquetas...');
  const tagData = [
    { name: 'Personal', color: '#3b82f6' }, // blue
    { name: 'Trabajo', color: '#10b981' }, // green
    { name: 'Ideas', color: '#f59e0b' }, // amber
    { name: 'Recetas', color: '#ef4444' }, // red
    { name: 'Viajes', color: '#8b5cf6' }, // purple
  ];

  const createdTags = await db
    .insert(tags)
    .values(
      tagData.map((tag) => ({
        userId: demoUser.id,
        name: tag.name,
        color: tag.color,
      })),
    )
    .returning();

  console.log(`✓ ${createdTags.length} etiquetas creadas`);

  // 3. Crear notas con contenido Markdown variado
  console.log('📄 Creando notas...');
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const notesData = [
    {
      title: 'Bienvenido a Notas Personales',
      body: `# Bienvenido

Esta es tu primera nota en **Notas Personales**.

## Características principales

- Escribe en **Markdown** con vista previa
- Organiza con etiquetas de colores
- Búsqueda de texto completo
- Autoguardado cada 800ms

¡Empieza a escribir tus ideas!`,
      isPinned: true,
      createdAt: monthAgo,
      updatedAt: now,
    },
    {
      title: 'Lista de tareas para hoy',
      body: `# Tareas del día

## Trabajo
- [x] Revisar correos
- [x] Reunión con el equipo
- [ ] Terminar informe trimestral
- [ ] Preparar presentación

## Personal
- [ ] Comprar víveres
- [ ] Llamar al médico
- [x] Hacer ejercicio`,
      isPinned: false,
      createdAt: dayAgo,
      updatedAt: dayAgo,
    },
    {
      title: 'Receta de paella valenciana',
      body: `# Paella Valenciana

## Ingredientes (4 personas)

- 400g de arroz bomba
- 1L de caldo de pollo
- 200g de pollo troceado
- 200g de conejo troceado
- 100g de judías verdes
- 100g de garrofón
- 2 tomates maduros
- Azafrán
- Aceite de oliva, sal

## Preparación

1. Sofreír el pollo y conejo en la paella con aceite
2. Añadir las judías y el garrofón
3. Incorporar el tomate rallado
4. Agregar el caldo caliente y el azafrán
5. Cuando hierva, añadir el arroz
6. Cocinar 18-20 minutos a fuego medio

> **Tip**: No remover el arroz una vez añadido para conseguir el socarrat perfecto.`,
      isPinned: false,
      createdAt: weekAgo,
      updatedAt: weekAgo,
    },
    {
      title: 'Ideas para el proyecto personal',
      body: `# Proyecto: App de Notas

## Funcionalidades MVP ✅
- Autenticación con JWT
- CRUD de notas
- Sistema de etiquetas
- Búsqueda full-text

## Funcionalidades futuras 🚀
- [ ] Compartir notas con otros usuarios
- [ ] Exportar a PDF/Markdown
- [ ] Modo offline
- [ ] Adjuntar imágenes
- [ ] Historial de versiones

## Stack técnico
\`\`\`
Frontend: React + TypeScript + Vite
Backend: Express + TypeScript
DB: PostgreSQL + Drizzle ORM
\`\`\``,
      isPinned: false,
      createdAt: weekAgo,
      updatedAt: new Date(weekAgo.getTime() + 60 * 60 * 1000),
    },
    {
      title: 'Notas del viaje a Barcelona',
      body: `# Viaje a Barcelona - Octubre 2024

## Lugares visitados

### La Sagrada Familia
Impresionante obra de Gaudí. Las vidrieras crean juegos de luz increíbles.
**Recomendación**: Comprar entradas con antelación.

### Park Güell
Vistas panorámicas de la ciudad. El banco ondulado con mosaicos es icónico.

### La Rambla
Paseo principal con ambiente vibrante. Cuidado con carteristas.

## Restaurantes recomendados
- **Cervecería Catalana**: Tapas excelentes
- **Els Quatre Gats**: Histórico, frecuentado por Picasso
- **Can Culleretes**: El restaurante más antiguo de Barcelona (1786)

---

*Definitivamente volveré el próximo año.*`,
      isPinned: false,
      createdAt: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
    },
    {
      title: 'Notas de reunión - Planificación Q4',
      body: `# Reunión de Planificación Q4

**Fecha**: 15 de septiembre 2024
**Asistentes**: Todo el equipo

## Objetivos del trimestre

1. Lanzar nueva versión de la plataforma
2. Reducir tiempo de respuesta en un 30%
3. Incrementar base de usuarios en 25%

## Acciones acordadas

- Juan: Revisar arquitectura de microservicios
- María: Diseñar nueva landing page
- Pedro: Implementar sistema de caché
- Laura: Preparar campaña de marketing

## Próxima reunión
📅 30 de septiembre, 10:00h`,
      isPinned: false,
      archivedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    },
    {
      title: 'Recursos de aprendizaje de TypeScript',
      body: `# Aprender TypeScript

## Documentación oficial
- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
- [TypeScript Deep Dive](https://basarat.gitbook.io/typescript/)

## Conceptos clave

### Tipos básicos
\`\`\`typescript
let nombre: string = "Juan";
let edad: number = 30;
let activo: boolean = true;
\`\`\`

### Interfaces
\`\`\`typescript
interface Usuario {
  id: string;
  email: string;
  nombre?: string;
}
\`\`\`

### Genéricos
\`\`\`typescript
function identity<T>(arg: T): T {
  return arg;
}
\`\`\`

## Ejercicios prácticos
1. Tipar una API REST existente
2. Crear types para estado de Redux
3. Implementar utility types personalizados`,
      isPinned: false,
      createdAt: monthAgo,
      updatedAt: new Date(monthAgo.getTime() + 5 * 24 * 60 * 60 * 1000),
    },
    {
      title: 'Citas inspiradoras',
      body: `# Citas que me inspiran

> "El único modo de hacer un gran trabajo es amar lo que haces."
> — Steve Jobs

> "La vida es lo que pasa mientras estás ocupado haciendo otros planes."
> — John Lennon

> "El éxito no es definitivo, el fracaso no es fatal: lo que cuenta es el valor para continuar."
> — Winston Churchill

> "No cuentes los días, haz que los días cuenten."
> — Muhammad Ali

---

**Reflexión personal**: Estas palabras me recuerdan mantener el enfoque en lo que realmente importa.`,
      isPinned: false,
      createdAt: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    },
    {
      title: '',
      body: `Nota sin título explícito

El sistema debería derivar el título de esta primera línea.

Esta es una nota de ejemplo para probar la derivación automática del título cuando el campo title está vacío.`,
      isPinned: false,
      createdAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    },
    {
      title: 'Nota archivada para borrar',
      body: `Esta nota está en la papelera y puede ser restaurada o purgada.

Es un ejemplo de borrado suave que mantiene el contenido pero lo oculta de las vistas principales.`,
      isPinned: false,
      deletedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      createdAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
      updatedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
    },
  ];

  const createdNotes = await db
    .insert(notes)
    .values(
      notesData.map((note) => ({
        userId: demoUser.id,
        title: note.title,
        body: note.body,
        isPinned: note.isPinned,
        archivedAt: note.archivedAt,
        deletedAt: note.deletedAt,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      })),
    )
    .returning();

  console.log(`✓ ${createdNotes.length} notas creadas`);

  // 4. Asociar etiquetas a notas
  console.log('🔗 Asociando etiquetas a notas...');
  
  // Mapeo: índice de nota -> índices de etiquetas
  const noteTagAssociations = [
    { noteIdx: 0, tagIdxs: [0] }, // Bienvenido -> Personal
    { noteIdx: 1, tagIdxs: [1] }, // Tareas -> Trabajo
    { noteIdx: 2, tagIdxs: [3] }, // Receta -> Recetas
    { noteIdx: 3, tagIdxs: [1, 2] }, // Ideas proyecto -> Trabajo, Ideas
    { noteIdx: 4, tagIdxs: [4, 0] }, // Viaje Barcelona -> Viajes, Personal
    { noteIdx: 5, tagIdxs: [1] }, // Reunión Q4 -> Trabajo
    { noteIdx: 6, tagIdxs: [2, 1] }, // TypeScript -> Ideas, Trabajo
    { noteIdx: 7, tagIdxs: [0] }, // Citas -> Personal
    { noteIdx: 8, tagIdxs: [0, 2] }, // Sin título -> Personal, Ideas
  ];

  const associations = noteTagAssociations.flatMap(({ noteIdx, tagIdxs }) =>
    tagIdxs.map((tagIdx) => ({
      noteId: createdNotes[noteIdx].id,
      tagId: createdTags[tagIdx].id,
    })),
  );

  await db.insert(noteTags).values(associations);

  console.log(`✓ ${associations.length} asociaciones nota-etiqueta creadas`);
  console.log('');
  console.log('✅ Seed completado exitosamente!');
  console.log('');
  console.log('📋 Resumen:');
  console.log(`   Usuario: ${demoUser.email}`);
  console.log(`   Contraseña: demo1234`);
  console.log(`   Notas: ${createdNotes.length}`);
  console.log(`   Etiquetas: ${createdTags.length}`);
  console.log('');
}

// Ejecutar seed y cerrar conexión
seed()
  .catch((err) => {
    console.error('❌ Error al ejecutar seed:', err);
    process.exit(1);
  })
  .finally(() => {
    process.exit(0);
  });
