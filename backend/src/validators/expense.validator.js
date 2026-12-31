import { z } from 'zod';
import { amount, businessDate } from '../utils/money.js';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max) => optional(z.string().trim().max(max));
const id = optional(z.uuid());

const vendor = { name: text(150), phone: optionalText(20), address: optionalText(300), gstin: optionalText(15), kind: z.enum(['SUPPLIER', 'PRIEST', 'EMPLOYEE']).default('SUPPLIER'),
  // Who to talk to, what they provide, and where a payment to them goes.
  contactPerson: optionalText(150),
  email: optional(z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'))),
  serviceType: optionalText(150),
  pan: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter a valid PAN')),
  bankName: optionalText(100),
  accountNumber: optional(z.string().trim().regex(/^\d{6,20}$/, 'Enter 6 to 20 digits')),
  ifsc: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code')),
  upiId: optional(z.string().trim().max(100).regex(/^[\w.-]{2,}@[A-Za-z]{2,}$/, 'Enter a valid UPI ID')),
};
export const vendorCreateSchema = z.strictObject(vendor);
export const vendorUpdateSchema = z.strictObject({ ...vendor, kind: z.enum(['SUPPLIER', 'PRIEST', 'EMPLOYEE']), isActive: z.boolean() }).partial();

const category = { name: text(80), nameTa: optionalText(80) };
export const categoryCreateSchema = z.strictObject(category);
export const categoryUpdateSchema = z.strictObject({ ...category, isActive: z.boolean() }).partial();

export const expenseSchema = z
  .strictObject({
    date: businessDate,
    categoryId: z.uuid(),
    vendorId: id,
    payeeName: optionalText(150),
    description: text(500),
    billNumber: optionalText(60),
    festivalId: id,
    amount,
    // For follow-up: when payment falls due, how urgent it is, and who asked for the spending.
    dueDate: optional(isoDate),
    priority: z.enum(['NORMAL', 'URGENT']).default('NORMAL'),
    requestedBy: optionalText(150),
    remarks: optionalText(300),
  })
  .refine((v) => !v.dueDate || v.dueDate >= v.date, { path: ['dueDate'], message: 'Due date is before the bill date' })
  .refine((v) => v.vendorId || v.payeeName, { path: ['payeeName'], message: 'Choose a vendor or enter who is paid' });

export const commentSchema = z.strictObject({ comment: optionalText(300) });
export const reasonSchema = z.strictObject({ reason: text(300) });

export const paymentSchema = z.strictObject({
  date: businessDate,
  amount,
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'ONLINE']),
  reference: optionalText(60),
  bankAccountId: id,
  idempotencyKey: z.uuid(),
});

export const expenseQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED']).optional(),
  categoryId: z.uuid().optional(),
  vendorId: z.uuid().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const budgetQuery = z.object({ date: isoDate.optional() });
// The committee resolution that passed the budget, recorded by whoever approves it.
export const budgetApprovalSchema = z.preprocess(
  (value) => value ?? {},
  z.strictObject({ resolutionNumber: optionalText(60), resolutionDate: optional(businessDate) }),
);
export const budgetSchema = z.strictObject({
  date: isoDate,
  remarks: optionalText(300),
  lines: z
    .array(z.strictObject({ categoryId: z.uuid(), amount, note: optionalText(200) }))
    .max(200)
    .refine((list) => new Set(list.map((l) => l.categoryId)).size === list.length, 'A category is listed twice'),
});
