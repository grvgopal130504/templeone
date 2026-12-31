import { z } from 'zod';
import { FUND_KINDS } from '../constants/accounts.js';
import { amount, businessDate, today } from '../utils/money.js';
import { isoDate, optional } from './temple.validator.js';

const text = (max) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max) => optional(z.string().trim().max(max));
const id = optional(z.uuid());

const payment = {
  date: businessDate,
  amount,
  method: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'ONLINE']),
  reference: optionalText(60),
  bankAccountId: id,
  idempotencyKey: z.uuid(),
  festivalId: id,
  sponsorId: id,
  // Printed on the receipt: whose name the offering or pooja is made in.
  inNameOf: optionalText(150),
  remarks: optionalText(300),
};

export const sandhaSchema = z.strictObject({
  ...payment,
  subscriptionId: id,
  kind: z.enum(['MONTHLY', 'YEARLY', 'FESTIVAL', 'VOLUNTARY']).default('VOLUNTARY'),
  memberId: id,
  familyId: id,
  payerName: optionalText(150),
  payerPhone: optional(z.string().trim().regex(/^\+?[0-9][0-9 -]{6,18}$/, 'Enter a valid phone number')),
});

export const donationSchema = z.strictObject({
  ...payment,
  fundId: z.uuid(),
  anonymous: z.boolean().default(false),
  memberId: id,
  donorName: optionalText(150),
  donorPhone: optionalText(20),
  donorAddress: optionalText(300),
  donorEmail: optional(z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address'))),
  donorPan: optional(z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Enter a valid PAN')),
});

export const cancelSchema = z.strictObject({ reason: text(300) });

// Who follows up on a plan, and around which day of the month.
const followUp = { collectorId: id, collectionDay: optional(z.coerce.number().int().min(1).max(28)), remarks: optionalText(300) };

export const subscriptionCreateSchema = z
  .strictObject({
    memberId: id,
    familyId: id,
    kind: z.enum(['MONTHLY', 'YEARLY', 'FESTIVAL']),
    name: text(120),
    amount,
    startDate: isoDate,
    endDate: optional(isoDate),
    ...followUp,
  })
  .refine((v) => Boolean(v.memberId) !== Boolean(v.familyId), { path: ['memberId'], message: 'Choose a member or a family' })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'End date is before start date' });
export const subscriptionUpdateSchema = z.strictObject({ name: text(120), endDate: optional(isoDate), isActive: z.boolean(), ...followUp }).partial();

// Purpose, goal and campaign period of a fund. All are for information: they never block a gift.
const campaign = { description: optionalText(300), targetAmount: optional(amount), startDate: optional(isoDate), endDate: optional(isoDate) };
const fund = { name: text(120), nameTa: optionalText(120), kind: z.enum(Object.keys(FUND_KINDS)), isRestricted: z.boolean(), ...campaign };
export const fundCreateSchema = z.strictObject({ ...fund, isRestricted: z.boolean().default(false) });
// The kind decides the income account, so it cannot change once money has been received.
export const fundUpdateSchema = z.strictObject({ name: fund.name, nameTa: fund.nameTa, isRestricted: fund.isRestricted, isActive: z.boolean(), ...campaign }).partial();

const range = { from: isoDate.default('2000-01-01'), to: isoDate.default(today) };
const paging = { page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) };
export const receiptQuery = z.object({
  ...paging,
  q: z.string().trim().max(100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  series: z.enum(['SDH', 'DON']).optional(),
  status: z.enum(['ISSUED', 'CANCELLED']).optional(),
  memberId: z.uuid().optional(),
});
export const rangeQuery = z.object(range);
export const pageQuery = z.object(paging);
export const dueQuery = z.object({ pendingOnly: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'), memberId: z.uuid().optional() });

// ---- hundi ----
// Labels for planning and follow-up: they do not change how a count is posted.
const boxDetails = {
  purpose: optional(z.enum(['GENERAL', 'ANNADANAM', 'TIRUPPANI', 'SPECIAL'])),
  openingFrequency: optional(z.enum(['WEEKLY', 'MONTHLY', 'QUARTERLY', 'FESTIVAL'])),
  installedOn: optional(businessDate),
  remarks: optionalText(300),
};
export const boxCreateSchema = z.strictObject({ code: z.string().trim().toUpperCase().pipe(text(20)), location: text(120), sealNumber: text(40), ...boxDetails });
export const boxUpdateSchema = z.strictObject({ location: text(120), isActive: z.boolean(), ...boxDetails }).partial();

export const openSchema = z.strictObject({
  boxId: z.uuid(),
  openedAt: z.iso.datetime({ offset: true }),
  sealFound: text(40),
  mismatchNote: optionalText(300),
  newSealNumber: text(40),
  keyHolders: text(300),
  witnesses: z
    .array(z.strictObject({ name: text(120), phone: optionalText(20) }))
    .max(20)
    .refine((list) => new Set(list.map((w) => w.name.toLowerCase())).size === list.length, 'A witness is listed twice'),
});

export const countSchema = z.strictObject({
  lines: z.array(z.strictObject({ kind: z.enum(['NOTE', 'COIN']), denomination: z.number().int().positive(), quantity: z.number().int().min(0).max(1_000_000) })).max(50),
  exceptions: z.array(z.strictObject({ kind: z.enum(['DAMAGED', 'SUSPECT', 'FOREIGN', 'CHEQUE', 'UNIDENTIFIED']), description: text(300) })).max(100).default([]),
});

export const reasonSchema = z.strictObject({ reason: text(300) });
export const depositSchema = z.strictObject({ bankAccountId: z.uuid(), amount, date: businessDate, slipNumber: text(40), differenceReason: optionalText(300) });
export const valuableSchema = z.strictObject({
  kind: z.enum(['GOLD', 'SILVER', 'OTHER']),
  description: text(300),
  weightGrams: optional(z.string().trim().regex(/^\d{1,9}(\.\d{1,3})?$/, 'Enter grams with up to 3 decimals')),
  custody: text(150),
});
export const digitalSchema = z.strictObject({ date: businessDate, amount, bankAccountId: z.uuid(), reference: text(60) });
export const collectionQuery = z.object({
  ...paging,
  boxId: z.uuid().optional(),
  status: z.enum(['DRAFT', 'COUNTED', 'VERIFIED', 'POSTED', 'DEPOSITED', 'CANCELLED']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export const reportQuery = z.object({ ...range, boxId: z.uuid().optional() });
export const attachQuery = z.object({ entity: z.enum(['OPENING', 'DEPOSIT_SLIP', 'VALUABLE']), valuableId: z.uuid().optional() });
