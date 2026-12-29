import { z } from 'zod';

// Messages are translation keys. The server validates everything again.
const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const optionalMatch = (pattern, message) => any.refine((v) => v === '' || pattern.test(v), message);
const email = any.refine((v) => v === '' || z.email().safeParse(v).success, 'validation.email');
const password = z
  .string()
  .refine((v) => v.length >= 12 && new TextEncoder().encode(v).length <= 72 && /[a-z]/i.test(v) && /\d/.test(v), 'validation.password');
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const pastDate = any.refine((v) => v === '' || (v >= '1900-01-01' && v <= today()), 'validation.date');

const contact = {
  address: any,
  city: any,
  district: any,
  state: any,
  pincode: optionalMatch(/^[1-9][0-9]{5}$/, 'validation.pincode'),
  phone: optionalMatch(/^\+?[0-9][0-9 -]{6,18}$/, 'validation.phone'),
  email,
};

export const organisationSchema = z.object({ name: required });
export const templeSchema = z.object({ name: required, nameTa: any, fyStartMonth: z.coerce.number(), ...contact });
export const templeCreateSchema = templeSchema.extend({
  organisationId: required,
  code: any.regex(/^[A-Za-z0-9]{2,8}$/, 'validation.code'),
});
export const bankSchema = z.object({
  isChit: z.boolean().optional(),
  bankName: required,
  branch: any,
  accountName: required,
  accountNumber: any.regex(/^[0-9]{6,20}$/, 'validation.account'),
  ifsc: any.regex(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, 'validation.ifsc'),
});
export const committeeSchema = z.object({ name: required, kind: required, description: any });
export const seatSchema = z
  .object({ position: required, responsibilities: any, startDate: any, endDate: any })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.date' });
export const seatCreateSchema = z
  .object({ memberId: required, position: required, responsibilities: any, startDate: any, endDate: any })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.date' });
export const memberSchema = z.object({
  name: required,
  nameTa: any,
  gender: any,
  dateOfBirth: pastDate,
  status: required,
  joinedOn: pastDate,
  notes: any,
  ...contact,
});
export const grantSchema = z.object({
  email: any.pipe(z.email('validation.email')),
  role: required,
  fullName: any,
  password: z.union([z.literal(''), password]),
});
export const userSchema = z.object({
  organisationId: required,
  fullName: required,
  email: any.pipe(z.email('validation.email')),
  password,
  orgAdmin: z.boolean().optional(),
});
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'validation.required'), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'validation.match' });
