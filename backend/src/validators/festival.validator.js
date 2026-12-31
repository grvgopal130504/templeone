import { z } from 'zod';
import { amount } from '../utils/money.js';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max) => optional(z.string().trim().max(max));
const ordered = [(v) => v.endDate >= v.startDate, { path: ['endDate'], message: 'End date is before start date' }];

export const festivalSchema = z
  .strictObject({
    name: text(150), nameTa: optionalText(150), startDate: isoDate, endDate: isoDate, notes: optionalText(1000),
    venue: optionalText(150),
    coordinatorName: optionalText(150),
    coordinatorPhone: optional(z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, 'Enter a valid phone number')),
    expectedDevotees: optional(z.coerce.number().int().min(1).max(10_000_000)),
    permissionNumber: optionalText(80),
  })
  .refine(...ordered);
export const budgetSchema = z.strictObject({ lines: z.array(z.strictObject({ categoryId: z.uuid(), amount })).max(100) });
export const sponsorSchema = z.strictObject({ name: text(150), phone: optionalText(20), pledged: amount, item: optionalText(150), notes: optionalText(300) });
export const volunteerSchema = z.strictObject({ name: text(150), phone: optionalText(20), duty: text(200), shift: optionalText(80) });
export const eventSchema = z.strictObject({
  festivalId: optional(z.uuid()),
  name: text(150),
  date: isoDate,
  startTime: optional(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:MM')),
  venue: optionalText(150),
  inCharge: optionalText(150),
  notes: optionalText(500),
});
export const reasonSchema = z.strictObject({ reason: text(300) });
export const monthQuery = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });
