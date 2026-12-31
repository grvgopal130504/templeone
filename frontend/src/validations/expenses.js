import { z } from 'zod';

// Messages are translation keys. The server validates everything again.
const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const amount = any.refine((v) => /^\d{1,13}(\.\d{1,2})?$/.test(v) && /[1-9]/.test(v), 'validation.amount');

export const expenseSchema = z
  .object({ festivalId: any.optional(), sponsorId: any.optional(), date: required, categoryId: required, vendorId: any, payeeName: any, description: required, billNumber: any, amount, dueDate: any.optional(), priority: any.optional(), requestedBy: any.optional(), remarks: any.optional() })
  .refine((v) => !v.dueDate || v.dueDate >= v.date, { path: ['dueDate'], message: 'validation.dueDate' })
  .refine((v) => v.vendorId || v.payeeName, { path: ['payeeName'], message: 'validation.required' });
export const paymentSchema = z
  .object({ date: required, amount, method: required, reference: any, bankAccountId: any })
  .refine((v) => v.method === 'CASH' || (v.reference && v.bankAccountId), { path: ['reference'], message: 'validation.required' });
export const vendorSchema = z.object({ name: required, kind: any, phone: any, address: any, gstin: any });
export const categorySchema = z.object({ name: required, nameTa: any });
export const commentSchema = z.object({ comment: any });
export const reasonSchema = z.object({ reason: required });
