import { z } from 'zod';

const required = z.string().trim().min(1, 'validation.required');
const any = z.string().trim();
const money = (re) => required.regex(re, 'validation.amount');

export const accountSchema = z.object({ code: required, name: required, nameTa: any, type: required, description: any.optional() });
export const cashSchema = z.object({ date: required, counted: money(/^\d{1,13}(\.\d{1,2})?$/), note: any });
export const statementSchema = z.object({ statementBalance: money(/^-?\d{1,13}(\.\d{1,2})?$/), statementRef: any.optional(), remarks: any.optional() });
export const reasonSchema = z.object({ reason: required });
export const accountEditSchema = accountSchema.pick({ name: true, nameTa: true, description: true });
