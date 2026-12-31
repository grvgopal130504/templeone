import { z } from 'zod';

const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');

export const festivalSchema = z
  .object({
    name: required, nameTa: any, startDate: required, endDate: required, notes: any,
    venue: any.optional(), coordinatorName: any.optional(), permissionNumber: any.optional(),
    coordinatorPhone: any.optional().refine((v) => !v || /^\+?[0-9][0-9 -]{6,18}$/.test(v), 'validation.phone'),
    expectedDevotees: any.optional().refine((v) => !v || /^[1-9]\d{0,6}$/.test(v), 'validation.count'),
  })
  .refine((v) => v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.endDate' });
export const sponsorSchema = z.object({ name: required, phone: any, pledged: amount, item: any.optional(), notes: any });
export const volunteerSchema = z.object({ name: required, phone: any, duty: required, shift: any.optional() });
export const eventSchema = z.object({ festivalId: any.optional(), name: required, date: required, startTime: any, venue: any, inCharge: any.optional(), notes: any });
export const reasonSchema = z.object({ reason: required });
