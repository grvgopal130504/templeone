import { z } from 'zod';

// Messages are translation keys. The server validates everything again.
const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');
const payment = { festivalId: any.optional(), sponsorId: any.optional(), date: required, amount, method: required, reference: any, bankAccountId: any };
const needsReference = [(v) => v.method === 'CASH' || (v.reference && v.bankAccountId), { path: ['reference'], message: 'validation.required' }];

export const sandhaSchema = z.object({ ...payment, kind: any, payerName: any }).refine(...needsReference);
export const donationSchema = z
  .object({ ...payment, fundId: required, anonymous: z.boolean(), donorName: any, donorPhone: any, donorAddress: any })
  .refine(...needsReference);
export const planSchema = z.object({ kind: required, name: required, amount, startDate: required, endDate: any });
export const fundSchema = z.object({ name: required, nameTa: any, kind: required, isRestricted: z.boolean() });
export const reasonSchema = z.object({ reason: required });
export const boxSchema = z.object({ code: required, location: required, sealNumber: required });
export const depositSchema = z.object({ bankAccountId: required, amount, date: required, slipNumber: required, differenceReason: any });
export const valuableSchema = z.object({
  kind: required,
  description: required,
  weightGrams: any.refine((v) => v === '' || /^\d{1,9}(\.\d{1,3})?$/.test(v), 'validation.amount'),
  custody: required,
});
export const digitalSchema = z.object({ date: required, amount, bankAccountId: required, reference: required });
