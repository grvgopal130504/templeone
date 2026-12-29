import { z } from 'zod';
import { AppError } from './http.js';

export const snapshot = (value) => (value == null ? undefined : JSON.parse(JSON.stringify(value)));

/** DATE columns travel as YYYY-MM-DD. */
export const toDate = (value) => (value ? new Date(`${value}T00:00:00Z`) : value === null ? null : undefined);
export const fromDate = (value) => (value ? value.toISOString().slice(0, 10) : null);

export const notFoundError = (what) => new AppError(404, 'NOT_FOUND', `${what} not found`);

export function idParam(value, what = 'Record') {
  if (!z.uuid().safeParse(value).success) throw notFoundError(what);
  return value;
}

export function parseQuery(schema, query) {
  const parsed = schema.safeParse(query);
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query');
  return parsed.data;
}
