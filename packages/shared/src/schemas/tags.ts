// packages/shared/src/schemas/tags.ts
//
// Esquemas Zod de etiquetas compartidos entre backend y frontend (tarea 6.5).
// El backend los usa en `middleware/validate.ts` para validar entradas; el
// frontend puede usarlos para validación local antes de enviar la petición.
import { z } from 'zod';

/**
 * Esquema de creación de etiqueta. Valida que:
 * - El nombre sea obligatorio y no vacío (Req 6.1)
 * - El color sea opcional y por defecto '#6b7280' (gris según schema.ts)
 * - El color, si se proporciona, sea un código hexadecimal válido
 */
export const createTagSchema = z.object({
  name: z.string().min(1, 'El nombre de la etiqueta no puede estar vacío'),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'El color debe ser un código hexadecimal válido (#RRGGBB)')
    .optional(),
});

export type CreateTagInput = z.infer<typeof createTagSchema>;

/**
 * Esquema de actualización de etiqueta. Ambos campos son opcionales, pero al
 * menos uno debe estar presente.
 */
export const updateTagSchema = z
  .object({
    name: z.string().min(1, 'El nombre de la etiqueta no puede estar vacío').optional(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'El color debe ser un código hexadecimal válido (#RRGGBB)')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.color !== undefined, {
    message: 'Debe proporcionar al menos un campo para actualizar',
  });

export type UpdateTagInput = z.infer<typeof updateTagSchema>;
