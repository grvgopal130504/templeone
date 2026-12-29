import { z } from 'zod';

// Messages are translation keys. The server validates again.
const email = z.string().trim().pipe(z.email('validation.email'));
const newPassword = z
  .string()
  .min(12, 'validation.password')
  .refine((v) => new TextEncoder().encode(v).length <= 72 && /[a-z]/i.test(v) && /\d/.test(v), 'validation.password');

export const loginSchema = z.object({ email, password: z.string().min(1, 'validation.required') });
export const forgotSchema = z.object({ email });
export const resetSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'validation.match' });
