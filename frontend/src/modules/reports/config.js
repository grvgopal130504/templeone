import {
  ArrowLeftRight, BookOpen, Calendar, CalendarDays, CalendarRange, Clock, Contact, FileText, Gavel, HeartHandshake, Landmark, PartyPopper,
  PiggyBank, Receipt, Scale, ScrollText, ShieldCheck, Store, TrendingDown, TrendingUp, UserRound, Wallet,
} from 'lucide-react';

/** The card menu: sections in order, each report with its icon. A report the API adds later lands under "Other". */
export const GROUPS = [
  { key: 'rep.group.collections', reports: { 'daily-collection': CalendarDays, 'monthly-collection': CalendarRange, 'annual-collection': Calendar, 'member-history': UserRound, 'pending-sandha': Clock, donations: HeartHandshake, donors: Contact } },
  { key: 'rep.group.spending', reports: { expenses: Receipt, vendors: Store, budget: PiggyBank } },
  { key: 'rep.group.programmes', reports: { festivals: PartyPopper, 'festival-statement': ScrollText, chit: Gavel } },
  { key: 'rep.group.accounting', reports: { 'income-ledger': TrendingUp, 'expense-ledger': TrendingDown, 'trial-balance': Scale, 'income-expenditure': ArrowLeftRight, 'balance-sheet': Landmark, 'general-ledger': BookOpen, 'cash-book': Wallet, 'bank-book': Landmark, audit: ShieldCheck } },
];
export const iconFor = (key) => GROUPS.find((g) => g.reports[key])?.reports[key] ?? FileText;

/*
 * Charts of each report, built from its own rows.
 *   x       column the rows are grouped by        values  columns added up (none = count the rows)
 *   month   group a date column by month          split   one slice per column in `values`
 *   where   leave rows out                        area    line over time instead of bars
 */
const notTotal = (r) => !String(r.account).startsWith('Total');
const entry = (r) => r.narration !== 'Opening balance';
/** Total and opening-balance lines are part of a report but are not records. */
export const isRecord = (r) => notTotal(r) && entry(r);
const bar = (x, values, more) => ({ type: 'bar', x, values, ...more });
const pie = (x, values, more) => ({ type: 'pie', x, values, ...more });
const split = (values) => ({ type: 'pie', values, split: true });
const periods = [bar('period', ['cash', 'other'], { time: true, stack: true }), split(['cash', 'other'])];
const ledger = (value) => [pie('account', [value]), bar('date', [value], { time: true, month: true })];
const book = [bar('date', ['balance'], { time: true, area: true, last: true }), bar('date', ['debit', 'credit'], { time: true, month: true, where: entry })];

export const CHARTS = {
  'daily-collection': periods,
  'monthly-collection': periods,
  'annual-collection': periods,
  'member-history': [pie('category', ['amount']), bar('date', ['amount'], { time: true, month: true })],
  'pending-sandha': [bar('name', ['paid', 'due']), pie('plan', ['due'])],
  donations: [pie('category', ['amount']), pie('method', ['amount']), bar('date', ['amount'], { time: true, month: true })],
  donors: [bar('name', ['amount']), pie('name', ['amount'])],
  expenses: [pie('category', ['amount']), bar('date', ['amount'], { time: true, month: true }), pie('status', ['amount'])],
  vendors: [bar('name', ['paid', 'unpaid'], { stack: true }), split(['paid', 'unpaid'])],
  budget: [bar('category', ['lastYear', 'budget', 'actual']), pie('category', ['actual'])],
  festivals: [bar('name', ['income', 'expense']), pie('status', [])],
  'festival-statement': [bar('name', ['income', 'expense']), split(['income', 'expense'])],
  chit: [bar('name', ['billed', 'collected', 'paidOut']), split(['collected', 'outstanding'])],
  'income-ledger': ledger('credit'),
  'expense-ledger': ledger('debit'),
  'trial-balance': [bar('account', ['debit', 'credit']), pie('account', ['debit']), pie('account', ['credit'])],
  'income-expenditure': [pie('group', ['amount'], { where: notTotal }), bar('account', ['amount'], { where: notTotal })],
  'balance-sheet': [pie('group', ['amount'], { where: notTotal }), bar('account', ['amount'], { where: notTotal })],
  'general-ledger': book,
  'cash-book': book,
  'bank-book': book,
  audit: [bar('action', []), pie('name', []), pie('entity', [])],
};

const LIMIT = { bar: 12, pie: 7 };

/** The label one row falls under in a chart. */
export const groupOf = (spec, row) => {
  const value = row[spec.x];
  if (value === undefined || value === null || value === '') return '—';
  return spec.month ? String(value).slice(0, 7) : String(value);
};

/** Adds the rows up for one chart. Time runs left to right; anything else is largest first, the tail as "others". */
export function summarise(spec, rows, others) {
  const kept = spec.where ? rows.filter(spec.where) : rows;
  const keys = spec.values.length ? spec.values : ['count'];
  if (spec.split) {
    return spec.values.map((key) => ({ name: key, value: kept.reduce((n, r) => n + Number(r[key] ?? 0), 0) })).filter((s) => s.value > 0);
  }
  const groups = new Map();
  for (const r of kept) {
    const name = groupOf(spec, r);
    const g = groups.get(name) ?? { name, ...Object.fromEntries(keys.map((k) => [k, 0])) };
    for (const k of keys) {
      if (k === 'count') g[k] += 1;
      // A running balance is not added: the last row of the period stands for it.
      else if (spec.last) g[k] = Number(r[k] ?? 0);
      else g[k] += Number(r[k] ?? 0);
    }
    groups.set(name, g);
  }
  let out = [...groups.values()];
  if (spec.time) return out.sort((a, b) => a.name.localeCompare(b.name));
  if (spec.type === 'pie') out = out.filter((g) => g[keys[0]] > 0);
  out.sort((a, b) => b[keys[0]] - a[keys[0]]);
  const limit = LIMIT[spec.type];
  if (out.length <= limit) return out;
  if (spec.type === 'bar') return out.slice(0, limit);
  return [...out.slice(0, limit), { name: others, rest: true, [keys[0]]: out.slice(limit).reduce((n, g) => n + g[keys[0]], 0) }];
}
