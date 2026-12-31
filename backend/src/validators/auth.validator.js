import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
// bcrypt only reads the first 72 bytes, so longer passwords are rejected.
export const newPassword = z
  .string()
  .min(12, 'At least 12 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Too long')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use letters and at least one number');

export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });
export const forgotSchema = z.strictObject({ email });
export const changePasswordSchema = z
  .strictObject({ currentPassword: z.string().min(1).max(200), password: newPassword })
  .refine((v) => v.password !== v.currentPassword, { path: ['password'], message: 'Choose a password different from the current one' });
export const resetSchema = z.strictObject({ token: z.string().min(20).max(200), password: newPassword });
