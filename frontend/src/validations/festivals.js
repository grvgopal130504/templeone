import { z } from 'zod';

const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');

export const festivalSchema = z
  .object({ name: required, nameTa: any, startDate: required, endDate: required, notes: any })
  .refine((v) => v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.required' });
export const sponsorSchema = z.object({ name: required, phone: any, pledged: amount, notes: any });
export const volunteerSchema = z.object({ name: required, phone: any, duty: required });
export const eventSchema = z.object({ festivalId: any.optional(), name: required, date: required, startTime: any, venue: any, notes: any });
export const reasonSchema = z.object({ reason: required });
