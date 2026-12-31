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

export const organisationSchema = z.object({
  ...contact,
  name: required,
  nameTa: any,
  type: required,
  registrationNumber: any,
  registrationDate: pastDate,
  pan: optionalMatch(/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/, 'validation.pan'),
  taxExemptionNumber: any,
  contactPerson: required,
  phone: required.pipe(contact.phone),
  city: required,
  district: required,
  state: required,
});
export const templeSchema = z.object({
  ...contact,
  name: required,
  nameTa: any,
  fyStartMonth: z.coerce.number(),
  category: required,
  mainDeity: required,
  hrceNumber: any,
  establishedYear: z.coerce.string().trim().refine((v) => v === '' || (/^[0-9]{1,4}$/.test(v) && Number(v) >= 1 && Number(v) <= new Date().getFullYear()), 'validation.year'),
  contactPerson: required,
  darshanHours: any,
  phone: required.pipe(contact.phone),
  city: required,
  district: required,
  state: required,
});
export const templeCreateSchema = templeSchema.extend({
  organisationId: required,
  code: any.regex(/^[A-Za-z0-9]{2,8}$/, 'validation.code'),
});
export const bankSchema = z.object({
  isChit: z.boolean().optional(),
  bankName: required,
  branch: required,
  accountType: required,
  signatories: required,
  openedOn: pastDate,
  upiId: optionalMatch(/^[\w.-]{2,}@[A-Za-z]{2,}$/, 'validation.upi'),
  accountName: required,
  accountNumber: any.regex(/^[0-9]{6,20}$/, 'validation.account'),
  ifsc: any.regex(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, 'validation.ifsc'),
});
export const committeeSchema = z
  .object({ name: required, nameTa: any, kind: required, description: any, formedOn: required, termEndsOn: any, meetingFrequency: required, resolutionNumber: any })
  .refine((v) => !v.termEndsOn || v.termEndsOn >= v.formedOn, { path: ['termEndsOn'], message: 'validation.date' });
export const seatSchema = z
  .object({ position: required, responsibilities: any, startDate: required, endDate: any })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.date' });
export const seatCreateSchema = z
  .object({ memberId: required, position: required, responsibilities: any, startDate: required, endDate: any })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.date' });
export const memberSchema = z.object({
  name: required,
  nameTa: any,
  gender: required,
  dateOfBirth: pastDate,
  guardianName: any,
  maritalStatus: any,
  weddingDate: pastDate,
  occupation: any,
  alternatePhone: optionalMatch(/^\+?[0-9][0-9 -]{6,18}$/, 'validation.phone'),
  nakshatram: any,
  rasi: any,
  gothram: any,
  bloodGroup: any,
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
  phone: optionalMatch(/^\+?[0-9][0-9 -]{6,18}$/, 'validation.phone'),
  validUntil: any.refine((v) => v === '' || v >= today(), 'validation.notPast'),
  note: any,
});
export const userSchema = z.object({
  organisationId: required,
  fullName: required,
  email: any.pipe(z.email('validation.email')),
  password,
  orgAdmin: z.boolean().optional(),
  phone: z.string().trim().refine((v) => !v || /^\+?[0-9][0-9 -]{6,18}$/.test(v), 'validation.phone').optional(),
  designation: z.string().trim().optional(),
});
export const userEditSchema = userSchema.pick({ fullName: true, phone: true, designation: true });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'validation.required'), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'validation.match' })
  .refine((v) => v.password !== v.currentPassword, { path: ['password'], message: 'validation.samePassword' });
