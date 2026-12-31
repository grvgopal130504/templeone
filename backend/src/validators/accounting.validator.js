import { z } from 'zod';
import { amount, businessDate, today } from '../utils/money.js';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const signed = z.string().trim().regex(/^-?\d{1,13}(\.\d{1,2})?$/, 'Enter an amount with at most 2 decimals');

export const accountSchema = z.strictObject({
  code: text(10), name: text(120), nameTa: optional(z.string().trim().max(120)), type: z.enum(['ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY']),
  description: optional(z.string().trim().max(300)),
});
// Code and type are fixed: posted entries depend on them.
export const accountUpdateSchema = z.strictObject({
  name: text(120), nameTa: optional(z.string().trim().max(120)), description: optional(z.string().trim().max(300)), isActive: z.boolean().optional(),
});
export const voucherSchema = z.strictObject({
  type: z.enum(['RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL', 'OPENING']),
  date: businessDate,
  narration: text(300),
  partyName: optional(z.string().trim().max(150)),
  referenceNo: optional(z.string().trim().max(60)),
  referenceDate: optional(businessDate),
  lines: z.array(z.strictObject({ accountId: z.uuid(), debit: optional(amount), credit: optional(amount) })).min(1).max(50),
});
export const reasonSchema = z.strictObject({ reason: text(300) });
export const voucherQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['DRAFT', 'POSTED', 'CANCELLED', 'REVERSED']).optional(),
});
export const clearSchema = z.strictObject({ clearedOn: optional(businessDate) });
export const reconcileQuery = z.object({ bankAccountId: z.uuid(), date: isoDate.default(today) });
export const reconcileSchema = z.strictObject({
  bankAccountId: z.uuid(), date: businessDate, statementBalance: signed,
  statementRef: optional(z.string().trim().max(60)), remarks: optional(z.string().trim().max(300)),
});
export const cashCountSchema = z.strictObject({ date: businessDate, counted: z.string().trim().regex(/^\d{1,13}(\.\d{1,2})?$/), note: optional(z.string().trim().max(300)) });
