// packages/shared/src/schemas/auth.ts
//
// Esquemas Zod de autenticación compartidos entre backend y frontend (tarea
// 4.7). El backend los usa en `middleware/validate.ts` para validar entradas;
// el frontend puede usarlos para validación local antes de enviar la petición.
import { z } from 'zod';

/**
 * Esquema de registro. Valida que:
 * - El email tenga formato válido (Req 1.3)
 * - La contraseña tenga al menos 8 caracteres (Req 1.1)
 * - El nombre de usuario (displayName) sea opcional
 */
export const registerSchema = z.object({
  email: z.string().email('Formato de correo inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  displayName: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Esquema de login. Valida que email y password estén presentes; la lógica de
 * negocio (verificación del hash) vive en el servicio (tarea 4.3).
 */
export const loginSchema = z.object({
  email: z.string().email('Formato de correo inválido'),
  password: z.string().min(1, 'La contraseña no puede estar vacía'),
});

export type LoginInput = z.infer<typeof loginSchema>;
