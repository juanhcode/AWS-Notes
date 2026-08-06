// apps/api/src/db/seed.ts
//
// Script de semilla (seed) para poblar la base de datos con datos de ejemplo.
// Requisito 10.4: crear un usuario de prueba con notas y etiquetas.
//
// Uso: npm run db:seed (desde apps/api)
import { db } from './client.js';
import { users, notes, tags, noteTags } from './schema.js';
import { hash } from 'argon2';
import { eq } from 'drizzle-orm';

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'demo1234';

async function seed() {
  console.log('🌱 Iniciando seed...');

  // 1. Verificar si el usuario demo ya existe
  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, DEMO_EMAIL),
  });

  let userId: string;

  if (existingUser) {
    console.log(`✓ Usuario demo ya existe (${existingUser.id})`);
    userId = existingUser.id;

    // Limpiar datos previos del usuario demo
    await db.delete(notes).where(eq(notes.userId, userId));
    await db.delete(tags).where(eq(tags.userId, userId));
    console.log('✓ Datos previos limpiados');
  } else {
    // Crear usuario demo
    const passwordHash = await hash(DEMO_PASSWORD);
    const [user] = await db
      .insert(users)
      .values({
        email: DEMO_EMAIL,
        passwordHash,
        displayName: 'Usuario Demo',
      })
      .returning();
    userId = user.id;
    console.log(`✓ Usuario demo creado (${userId})`);
  }

  // 2. Crear etiquetas con colores
  const tagData = [
    { name: 'Trabajo', color: '#3b82f6' }, // blue-500
    { name: 'Personal', color: '#10b981' }, // green-500
    { name: 'Ideas', color: '#f59e0b' }, // amber-500
    { name: 'Urgente', color: '#ef4444' }, // red-500
    { name: 'Recetas', color: '#8b5cf6' }, // violet-500
  ];

  const createdTags = await db
    .insert(tags)
    .values(
      tagData.map((tag) => ({
        userId,
        name: tag.name,
        color: tag.color,
      })),
    )
    .returning();

  console.log(`✓ ${createdTags.length} etiquetas creadas`);

  // Mapeo de nombre a id de etiqueta
  const tagMap = new Map(createdTags.map((t) => [t.name, t.id]));

  // 3. Crear notas con Markdown variado
  const notesData = [
    {
      title: 'Bienvenido a Notas',
      body: `# Bienvenido a tu aplicación de notas

Esta es tu primera nota. Puedes escribir en **Markdown** y organizar tus ideas.

## Características

- Escribe con formato Markdown
- Organiza con etiquetas
- Busca por texto completo
- Archiva o elimina notas que no necesites

¡Empieza a escribir!`,
      isPinned: true,
      tagIds: ['Personal'],
    },
    {
      title: 'Lista de tareas del proyecto',
      body: `# Proyecto Q3

## Pendientes
- [ ] Revisar diseño de la API
- [ ] Implementar autenticación
- [ ] Escribir tests de integración
- [x] Configurar Docker Compose

## Notas
El deadline es el 15 de este mes. Coordinar con el equipo de backend.`,
      isPinned: false,
      tagIds: ['Trabajo', 'Urgente'],
    },
    {
      title: 'Receta de pasta carbonara',
      body: `# Pasta Carbonara

## Ingredientes
- 400g de espaguetis
- 200g de panceta o guanciale
- 4 yemas de huevo
- 100g de queso pecorino romano
- Pimienta negra recién molida
- Sal

## Preparación
1. Cocer la pasta en agua con sal
2. Dorar la panceta en una sartén
3. Mezclar las yemas con el queso rallado
4. Combinar todo fuera del fuego

**Tip:** Nunca añadir nata. La cremosidad viene de las yemas y el queso.`,
      isPinned: false,
      tagIds: ['Recetas', 'Personal'],
    },
    {
      title: '',
      body: `A veces las mejores ideas vienen sin título.

Esta es una nota rápida capturada al vuelo. El sistema automáticamente usa la primera línea como título en el listado.`,
      isPinned: false,
      tagIds: ['Ideas'],
    },
    {
      title: 'Apuntes de la reunión del lunes',
      body: `## Asistentes
- María (PM)
- Juan (Dev)
- Ana (Design)

## Acuerdos
- Nueva iteración del diseño para el viernes
- Priorizar la feature de búsqueda
- Daily a las 9:30 AM

## Acciones
- @Juan: revisar PR #142
- @Ana: mockups de la vista móvil`,
      isPinned: false,
      tagIds: ['Trabajo'],
    },
    {
      title: 'Libros pendientes de leer',
      body: `# Lista de lectura 2024

1. **Dune** - Frank Herbert
2. **El nombre del viento** - Patrick Rothfuss
3. **Fundación** - Isaac Asimov
4. **Neuromante** - William Gibson

> La lectura es esencial.`,
      isPinned: false,
      tagIds: ['Personal'],
    },
    {
      title: 'Nota archivada de ejemplo',
      body: `Esta nota está archivada. No aparece en el listado principal, pero puedes encontrarla en la vista "Archivadas".

Es útil para notas que no necesitas ver a diario pero quieres conservar.`,
      isPinned: false,
      tagIds: ['Personal'],
      archived: true,
    },
  ];

  const createdNotes = [];
  for (const noteData of notesData) {
    const [note] = await db
      .insert(notes)
      .values({
        userId,
        title: noteData.title,
        body: noteData.body,
        isPinned: noteData.isPinned,
        archivedAt: noteData.archived ? new Date() : null,
      })
      .returning();

    // Asociar etiquetas
    if (noteData.tagIds.length > 0) {
      const noteTagValues = noteData.tagIds
        .map((tagName) => {
          const tagId = tagMap.get(tagName);
          if (!tagId) return null;
          return { noteId: note.id, tagId };
        })
        .filter((v) => v !== null);

      if (noteTagValues.length > 0) {
        await db.insert(noteTags).values(noteTagValues as any);
      }
    }

    createdNotes.push(note);
  }

  console.log(`✓ ${createdNotes.length} notas creadas`);
  console.log('');
  console.log('🎉 Seed completado con éxito');
  console.log('');
  console.log('Credenciales de prueba:');
  console.log(`  Email: ${DEMO_EMAIL}`);
  console.log(`  Password: ${DEMO_PASSWORD}`);
}

seed()
  .then(() => {
    console.log('✓ Proceso finalizado');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error en el seed:', error);
    process.exit(1);
  });
