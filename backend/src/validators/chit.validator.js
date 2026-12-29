import { z } from 'zod';
import { amount, businessDate } from '../utils/money.js';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const percent = z.string().trim().regex(/^\d{1,2}(\.\d{1,2})?$/, 'Enter a percentage below 100');

export const schemeSchema = z.strictObject({
  name: text(100),
  chitValue: amount,
  tickets: z.coerce.number().int().min(2).max(100),
  commissionPercent: percent,
  maxDiscountPercent: percent,
  dividendMethod: z.enum(['CURRENT', 'NEXT', 'ACCUMULATE']),
  roundingUnit: z.enum(['0.01', '1', '10']),
});
export const activeSchema = z.strictObject({ isActive: z.boolean() });
export const groupSchema = z.strictObject({ schemeId: z.uuid(), code: z.string().trim().toUpperCase().pipe(text(20)), name: text(100), startDate: isoDate });
export const ticketSchema = z.strictObject({ memberId: z.uuid() });
export const auctionSchema = z.strictObject({ date: businessDate });
export const bidSchema = z.strictObject({ ticketId: z.uuid(), discount: amount });
export const closeSchema = z.strictObject({ ticketId: optional(z.uuid()) });
export const reasonSchema = z.strictObject({ reason: text(300) });

const money = {
  date: businessDate,
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'ONLINE']),
  reference: optional(z.string().trim().max(60)),
  bankAccountId: optional(z.uuid()),
};
export const collectSchema = z.strictObject({ ...money, amount, idempotencyKey: z.uuid() });
export const prizeSchema = z.strictObject({ ...money, guarantor: optional(z.string().trim().max(300)) });
export const settleSchema = z.strictObject(money);
