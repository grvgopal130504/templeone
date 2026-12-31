import { z } from 'zod';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max) => optional(z.string().trim().max(max));

export const STATUSES = ['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'DECEASED'];
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'];

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const pastDate = isoDate.refine((v) => v >= '1900-01-01' && v <= today(), 'Date must be between 1900 and today');

export const MARITAL = ['SINGLE', 'MARRIED', 'WIDOWED', 'DIVORCED'];
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const NAKSHATRAMS = ['ASHWINI', 'BHARANI', 'KARTHIGAI', 'ROHINI', 'MIRUGASIRISHAM', 'THIRUVATHIRAI', 'PUNARPOOSAM', 'POOSAM', 'AYILYAM', 'MAGAM', 'POORAM', 'UTHIRAM', 'HASTHAM', 'CHITHIRAI', 'SWATHI', 'VISAKAM', 'ANUSHAM', 'KETTAI', 'MOOLAM', 'POORADAM', 'UTHIRADAM', 'THIRUVONAM', 'AVITTAM', 'SADHAYAM', 'POORATTATHI', 'UTHIRATTATHI', 'REVATHI'];
export const RASIS = ['MESHAM', 'RISHABAM', 'MITHUNAM', 'KADAGAM', 'SIMMAM', 'KANNI', 'THULAM', 'VIRUCHIGAM', 'DHANUSU', 'MAGARAM', 'KUMBAM', 'MEENAM'];
const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, 'Enter a valid phone number');

const memberFields = {
  guardianName: optionalText(150),
  maritalStatus: optional(z.enum(MARITAL)),
  weddingDate: optional(pastDate),
  occupation: optionalText(100),
  alternatePhone: optional(phone),
  nakshatram: optional(z.enum(NAKSHATRAMS)),
  rasi: optional(z.enum(RASIS)),
  gothram: optionalText(80),
  bloodGroup: optional(z.enum(BLOOD_GROUPS)),
  name: text(150),
  nameTa: optionalText(150),
  gender: z.enum(GENDERS),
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
// Old registers often lack the gender, so a spreadsheet may leave it out.
export const memberImportSchema = memberCreateSchema.extend({ gender: optional(z.enum(GENDERS)) });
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
const familyFields = {
  name: text(150),
  nameTa: optionalText(150),
  kulaDeivam: optionalText(150),
  gothram: optionalText(80),
  nativePlace: optionalText(80),
  city: optionalText(80),
  phone: optional(phone),
  address: optionalText(300),
  // Every family has a head, chosen from its members.
  headMemberId: z.uuid(),
  members: relatives,
};
export const familyCreateSchema = z.strictObject({ ...familyFields, members: relatives.default([]) });
export const familyUpdateSchema = z.strictObject(familyFields).partial();
