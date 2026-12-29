import prismaClient from '@prisma/client';
import { z } from 'zod';

// Money is Decimal end to end. It never passes through a JavaScript float.
export const { Decimal } = prismaClient.Prisma;
export const ZERO = new Decimal(0);
export const sum = (values) => values.reduce((total, v) => total.plus(v ?? 0), ZERO);

export const amount = z
  .string()
  .trim()
  .regex(/^\d{1,13}(\.\d{1,2})?$/, 'Enter an amount with at most 2 decimals')
  .refine((v) => /[1-9]/.test(v), 'Amount must be more than zero');

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const businessDate = z.iso.date().refine((v) => v >= '2000-01-01' && v <= today(), 'Date cannot be in the future');
