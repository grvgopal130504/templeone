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
const format = (pattern, message) => any.refine((v) => !v || pattern.test(v), message);
export const vendorSchema = z
  .object({
    name: required, kind: any, phone: format(/^\+?[0-9][0-9 -]{6,18}$/, 'validation.phone'), address: any, gstin: any,
    contactPerson: any, email: any.refine((v) => !v || z.email().safeParse(v).success, 'validation.email'), serviceType: any,
    pan: format(/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/, 'validation.pan'), bankName: any, accountNumber: format(/^\d{6,20}$/, 'validation.account'),
    ifsc: format(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, 'validation.ifsc'), upiId: format(/^[\w.-]{2,}@[A-Za-z]{2,}$/, 'validation.upi'),
  })
  .refine((v) => !v.accountNumber || v.ifsc, { path: ['ifsc'], message: 'validation.required' });
export const categorySchema = z.object({ name: required, nameTa: any });
export const commentSchema = z.object({ comment: any });
export const reasonSchema = z.object({ reason: required });
export const budgetApprovalSchema = z.object({ resolutionNumber: any, resolutionDate: any });
