import { z } from 'zod';
import { TEMPLE_ROLES } from '../constants/permissions.js';
import { newPassword } from './auth.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
// Empty strings from forms become null.
export const optional = (schema) => z.preprocess((v) => (v === '' ? null : v), schema.nullable().optional());
const optionalText = (max) => optional(z.string().trim().max(max));
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, 'Enter a valid phone number');
const pincode = z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a 6-digit PIN code');
export const isoDate = z.iso.date();

export const organisationSchema = z.strictObject({ name: text(150) });

const contact = {
  address: optionalText(300),
  city: optionalText(80),
  district: optionalText(80),
  state: optionalText(80),
  pincode: optional(pincode),
  phone: optional(phone),
  email: optional(email),
};

const templeFields = {
  name: text(150),
  nameTa: optionalText(150),
  fyStartMonth: z.coerce.number().int().min(1).max(12).default(4),
  ...contact,
};
export const templeCreateSchema = z.strictObject({
  organisationId: z.uuid().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, '2 to 8 letters or digits'),
  ...templeFields,
});
export const templeUpdateSchema = z.strictObject({ ...templeFields, fyStartMonth: z.coerce.number().int().min(1).max(12),
  isActive: z.boolean(),
  hundiMinWitnesses: z.coerce.number().int().min(2).max(10),
  denominations: z
    .array(z.strictObject({ kind: z.enum(['NOTE', 'COIN']), value: z.number().int().positive().max(10_000) }))
    .min(1)
    .max(30)
    .refine((list) => new Set(list.map((d) => d.kind + d.value)).size === list.length, 'A denomination is listed twice'),
}).partial();

const bankFields = {
  bankName: text(100),
  branch: optionalText(100),
  accountName: text(150),
  accountNumber: z.string().trim().regex(/^[0-9]{6,20}$/, '6 to 20 digits'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code'),
};
// Whether an account holds chit money is decided when it is added.
export const bankCreateSchema = z.strictObject({ ...bankFields, isChit: z.boolean().default(false) });
export const bankUpdateSchema = z.strictObject({ ...bankFields, isActive: z.boolean() }).partial();

const committeeFields = { name: text(120), kind: z.enum(['TRUSTEE_BOARD', 'COMMITTEE']), description: optionalText(500) };
export const committeeCreateSchema = z.strictObject(committeeFields);
export const committeeUpdateSchema = z.strictObject({ ...committeeFields, isActive: z.boolean() }).partial();

const seatFields = {
  position: text(80),
  responsibilities: optionalText(500),
  startDate: optional(isoDate),
  endDate: optional(isoDate),
};
export const seatCreateSchema = z.strictObject({ memberId: z.uuid(), ...seatFields });
export const seatUpdateSchema = z.strictObject(seatFields).partial();

export const grantSchema = z.strictObject({
  email,
  role: z.enum(TEMPLE_ROLES),
  // Needed only when no account exists for the email yet.
  fullName: optionalText(150),
  password: optional(newPassword),
});
export const userCreateSchema = z.strictObject({
  email,
  fullName: text(150),
  password: newPassword,
  organisationId: z.uuid().optional(),
  orgAdmin: z.boolean().default(false),
});
export const userUpdateSchema = z.strictObject({ isActive: z.boolean() });
export const userPasswordSchema = z.strictObject({ password: newPassword });
