import { z } from 'zod';

const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');
const percent = any.refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v), 'validation.amount');
const money = { date: required, method: required, reference: any, bankAccountId: any };
const needsReference = [(v) => v.method === 'CASH' || (v.reference && v.bankAccountId), { path: ['reference'], message: 'validation.required' }];

export const schemeSchema = z.object({
  name: required, chitValue: amount, tickets: z.coerce.number().int().min(2, 'validation.required').max(100),
  commissionPercent: percent, maxDiscountPercent: percent, dividendMethod: required, roundingUnit: required,
});
const details = {
  registrationNumber: any.optional(), registrationDate: any.optional(), foremanName: any.optional(), auctionPlace: any.optional(), remarks: any.optional(),
  auctionDay: any.optional().refine((v) => !v || (/^\d{1,2}$/.test(v) && v >= 1 && v <= 28), 'validation.monthDay'),
};
export const groupSchema = z.object({ schemeId: required, code: required, name: required, startDate: required, ...details });
export const groupEditSchema = z.object({ name: required, ...details });
export const nomineeSchema = z.object({ nomineeName: any, nomineeRelation: any, nomineePhone: any.refine((v) => !v || /^\+?[0-9][0-9 -]{6,18}$/.test(v), 'validation.phone') });
export const dateSchema = z.object({ date: required });
export const bidSchema = z.object({ ticketId: required, discount: amount });
export const closeSchema = z.object({ ticketId: any });
export const collectSchema = z.object({ ...money, amount }).refine(...needsReference);
export const prizeSchema = z.object({ ...money, guarantor: any }).refine(...needsReference);
export const settleSchema = z.object(money).refine(...needsReference);
export const reasonSchema = z.object({ reason: required });
