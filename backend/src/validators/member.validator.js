import { z } from 'zod';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max) => optional(z.string().trim().max(max));

export const STATUSES = ['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'DECEASED'];
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'];

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const pastDate = isoDate.refine((v) => v >= '1900-01-01' && v <= today(), 'Date must be between 1900 and today');

const memberFields = {
  name: text(150),
  nameTa: optionalText(150),
  gender: optional(z.enum(GENDERS)),
  dateOfBirth: optional(pastDate),
  phone: optional(z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, 'Enter a valid phone number')),
  email: optional(z.string().trim().toLowerCase().max(254).pipe(z.email())),
  address: optionalText(300),
  city: optionalText(80),
  district: optionalText(80),
  state: optionalText(80),
  pincode: optional(z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a 6-digit PIN code')),
  status: z.enum(STATUSES),
  joinedOn: optional(pastDate),
  notes: optionalText(1000),
};
export const memberCreateSchema = z.strictObject({ ...memberFields, status: z.enum(STATUSES).default('ACTIVE') });
export const memberUpdateSchema = z.strictObject(memberFields).partial();

export const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const relatives = z
  .array(z.strictObject({ memberId: z.uuid(), relationship: optionalText(60) }))
  .max(50)
  .refine((list) => new Set(list.map((m) => m.memberId)).size === list.length, 'A member is listed twice');
const familyFields = { name: text(150), address: optionalText(300), headMemberId: optional(z.uuid()), members: relatives };
export const familyCreateSchema = z.strictObject({ ...familyFields, members: relatives.default([]) });
export const familyUpdateSchema = z.strictObject(familyFields).partial();
