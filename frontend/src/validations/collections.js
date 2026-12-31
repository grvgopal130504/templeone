import { z } from 'zod';

// Messages are translation keys. The server validates everything again.
const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');
const payment = { inNameOf: any.optional(), remarks: any.optional(), festivalId: any.optional(), sponsorId: any.optional(), date: required, amount, method: required, reference: any, bankAccountId: any };
const needsReference = [(v) => v.method === 'CASH' || (v.reference && v.bankAccountId), { path: ['reference'], message: 'validation.required' }];

export const sandhaSchema = z.object({ ...payment, kind: any.optional(), payerName: any.optional(), payerPhone: any.optional().refine((v) => !v || /^\+?[0-9][0-9 -]{6,18}$/.test(v), 'validation.phone') }).refine(...needsReference);
export const donationSchema = z
  .object({ ...payment, fundId: required, anonymous: z.boolean(), donorName: any, donorPhone: any, donorAddress: any, donorEmail: any.optional().refine((v) => !v || z.email().safeParse(v).success, 'validation.email'), donorPan: any.optional().refine((v) => !v || /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(v), 'validation.pan') })
  .refine(...needsReference);
const followUp = { collectorId: any.optional(), collectionDay: any.optional().refine((v) => !v || (/^\d{1,2}$/.test(v) && v >= 1 && v <= 28), 'validation.monthDay'), remarks: any.optional() };
export const planSchema = z.object({ kind: required, name: required, amount, startDate: required, endDate: any, ...followUp });
export const fundSchema = z
  .object({ name: required, nameTa: any, kind: required, isRestricted: z.boolean(), description: any, targetAmount: any.refine((v) => v === '' || (/^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v)), 'validation.amount'), startDate: any, endDate: any })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'validation.endDate' });
export const reasonSchema = z.object({ reason: required });
export const boxSchema = z.object({ code: required, location: required, sealNumber: required, purpose: any.optional(), openingFrequency: any.optional(), installedOn: any.optional(), remarks: any.optional() });
export const depositSchema = z.object({ bankAccountId: required, amount, date: required, slipNumber: required, differenceReason: any });
export const valuableSchema = z.object({
  kind: required,
  description: required,
  weightGrams: any.refine((v) => v === '' || /^\d{1,9}(\.\d{1,3})?$/.test(v), 'validation.amount'),
  custody: required,
});
export const digitalSchema = z.object({ date: required, amount, bankAccountId: required, reference: required });
export const planEditSchema = planSchema.pick({ name: true, endDate: true, collectorId: true, collectionDay: true, remarks: true });
