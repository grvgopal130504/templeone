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
 * Charts of each report, built from its own rows. The first one is the large tile.
 *   x       column the rows are grouped by      values  columns added up (none = count the rows)
 *   month / day   group a date column that way   split   one slice per column in `values`
 *   where   leave rows out                      cumulative  running total over time
 *   gauge   share of `part` columns in `whole`   scatter  one dot for each row
 */
const notTotal = (r) => !String(r.account).startsWith('Total');
const entry = (r) => r.narration !== 'Opening balance';
/** Total and opening-balance lines are part of a report but are not records. */
export const isRecord = (r) => notTotal(r) && entry(r);
/** Statements list balances, so an average or largest line says nothing. */
export const STATEMENTS = ['trial-balance', 'income-expenditure', 'balance-sheet'];

const chart = (type) => (x, values, more) => ({ type, x, values, ...more });
const [bar, hbar, line, area, composed, pie, donut, radar, radial, treemap, funnel] =
  ['bar', 'hbar', 'line', 'area', 'composed', 'pie', 'donut', 'radar', 'radial', 'treemap', 'funnel'].map(chart);
const split = (values, type = 'donut') => ({ type, values, split: true });
const scatter = (x, y, more) => ({ type: 'scatter', x, values: [y], ...more });
const gauge = (part, whole) => ({ type: 'gauge', part, whole, values: whole });

const time = { time: true };
const monthly = { time: true, month: true };

const periods = [
  composed('period', ['amount'], { ...time, cumulative: true }),
  split(['cash', 'other']),
  area('period', ['cash', 'other'], { ...time, stack: true }),
  line('period', ['count'], time),
  radar('period', ['cash', 'other'], time),
  funnel('period', ['amount']),
];

const ledger = (side) => [
  composed('date', [side], { ...monthly, cumulative: true }),
  donut('account', [side]),
  hbar('account', [side]),
  radar('account', [side]),
  treemap('account', [side]),
  scatter('date', side),
];

const book = [
  area('date', ['balance'], { time: true, last: true }),
  split(['debit', 'credit']),
  bar('date', ['debit', 'credit'], { ...monthly, where: entry }),
  line('date', ['debit', 'credit'], { ...monthly, where: entry, cumulative: true }),
  radar('date', ['debit', 'credit'], { ...monthly, where: entry }),
  scatter('date', 'debit', { where: (r) => entry(r) && Number(r.debit) > 0 }),
];

const statement = [
  hbar('account', ['amount'], { where: notTotal }),
  donut('group', ['amount'], { where: notTotal }),
  treemap('account', ['amount'], { where: notTotal }),
  radar('account', ['amount'], { where: notTotal }),
  funnel('account', ['amount'], { where: notTotal }),
  bar('group', ['amount'], { where: notTotal }),
];

export const CHARTS = {
  'daily-collection': periods,
  'monthly-collection': periods,
  'annual-collection': periods,
  'member-history': [
    composed('date', ['amount'], { ...monthly, cumulative: true }),
    donut('category', ['amount']),
    pie('method', ['amount']),
    radial('category', ['amount']),
    scatter('date', 'amount'),
    treemap('category', ['amount']),
  ],
  'pending-sandha': [
    bar('name', ['paid', 'due'], { stack: true }),
    gauge(['paid'], ['paid', 'due']),
    donut('plan', ['due']),
    hbar('name', ['due']),
    radar('collector', ['paid', 'due']),
    treemap('name', ['due']),
  ],
  donations: [
    composed('date', ['amount'], { ...monthly, cumulative: true }),
    donut('category', ['amount']),
    pie('method', ['amount']),
    funnel('name', ['amount']),
    radar('category', ['amount']),
    treemap('name', ['amount']),
    scatter('date', 'amount'),
  ],
  donors: [
    hbar('name', ['amount']),
    donut('name', ['amount']),
    treemap('name', ['amount']),
    funnel('name', ['amount']),
    radial('name', ['amount']),
    scatter('last', 'amount'),
  ],
  expenses: [
    composed('date', ['amount'], { ...monthly, cumulative: true }),
    donut('category', ['amount']),
    pie('status', ['amount']),
    hbar('name', ['amount']),
    radar('category', ['amount']),
    treemap('category', ['amount']),
  ],
  vendors: [
    bar('name', ['paid', 'unpaid'], { stack: true }),
    gauge(['paid'], ['paid', 'unpaid']),
    donut('service', ['paid']),
    hbar('name', ['paid']),
    radar('name', ['paid', 'unpaid']),
    treemap('name', ['paid']),
  ],
  budget: [
    composed('category', ['budget', 'lastYear'], { line: 'actual' }),
    gauge(['actual'], ['budget']),
    radar('category', ['budget', 'actual']),
    donut('category', ['actual']),
    hbar('category', ['remaining']),
    treemap('category', ['budget']),
  ],
  festivals: [
    bar('name', ['income', 'expense']),
    gauge(['expense'], ['income']),
    donut('status', []),
    line('date', ['balance'], time),
    radar('name', ['income', 'expense']),
    treemap('name', ['expense']),
  ],
  'festival-statement': [
    bar('name', ['income', 'expense']),
    split(['income', 'expense']),
    line('date', ['income', 'expense'], { ...time, cumulative: true }),
    radar('group', ['income', 'expense']),
    hbar('name', ['income']),
    treemap('name', ['expense']),
  ],
  chit: [
    bar('name', ['billed', 'collected', 'paidOut']),
    gauge(['collected'], ['billed']),
    split(['collected', 'outstanding']),
    hbar('name', ['outstanding']),
    radar('name', ['billed', 'collected']),
    pie('status', []),
  ],
  'income-ledger': ledger('credit'),
  'expense-ledger': ledger('debit'),
  'trial-balance': [
    bar('account', ['debit', 'credit']),
    donut('account', ['debit']),
    pie('account', ['credit']),
    treemap('account', ['debit']),
    hbar('account', ['credit']),
    radar('account', ['debit', 'credit']),
  ],
  'income-expenditure': statement,
  'balance-sheet': statement,
  'general-ledger': book,
  'cash-book': book,
  'bank-book': book,
  audit: [
    area('at', [], { time: true, day: true }),
    donut('name', []),
    hbar('action', []),
    radar('entity', []),
    treemap('entity', []),
    funnel('action', []),
  ],
};

/** The most groups each chart can show before it stops being readable. */
const LIMIT = { bar: 10, hbar: 8, composed: 12, line: 12, area: 12, pie: 6, donut: 6, radar: 7, radial: 6, treemap: 12, funnel: 6 };
const PARTS = ['pie', 'donut', 'radial', 'treemap', 'funnel']; // shares of a whole: only positive values

export const DATE_COLUMNS = ['date', 'last'];

const isoDay = (value) => {
  const text = String(value);
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text); // the audit report prints its time as dd/mm/yyyy
  return dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : text.slice(0, 10);
};

/** The label one row falls under in a chart. */
export const groupOf = (spec, row) => {
  const value = row[spec.x];
  if (value === undefined || value === null || value === '') return '—';
  if (spec.month) return isoDay(value).slice(0, 7);
  return spec.day ? isoDay(value) : String(value);
};

const sum = (rows, keys) => keys.reduce((n, k) => n + rows.reduce((m, r) => m + Number(r[k] ?? 0), 0), 0);

/** Adds the rows up for one chart. Time runs left to right; anything else is largest first, the tail as "others". */
export function summarise(spec, rows, others) {
  const kept = spec.where ? rows.filter(spec.where) : rows;
  if (spec.type === 'gauge') {
    const whole = sum(kept, spec.whole);
    return whole > 0 ? [{ name: spec.part[0], value: sum(kept, spec.part), whole }] : [];
  }
  if (spec.type === 'scatter') {
    const dates = DATE_COLUMNS.includes(spec.x);
    return kept
      .map((r) => ({ name: r.name ?? r.account ?? r.narration ?? r.category ?? '', x: dates ? Date.parse(isoDay(r[spec.x])) : Number(r[spec.x]), y: Number(r[spec.values[0]] ?? 0) }))
      .filter((d) => Number.isFinite(d.x) && d.y > 0);
  }
  if (spec.split) return spec.values.map((key) => ({ name: key, value: sum(kept, [key]) })).filter((s) => s.value > 0);

  const keys = [...(spec.values.length ? spec.values : ['count']), ...(spec.line ? [spec.line] : [])];
  const groups = new Map();
  for (const r of kept) {
    const name = groupOf(spec, r);
    const g = groups.get(name) ?? { name, ...Object.fromEntries(keys.map((k) => [k, 0])) };
    for (const k of keys) {
      if (!spec.values.length) g[k] += 1;
      // A running balance is not added: the last row of the period stands for it.
      else if (spec.last) g[k] = Number(r[k] ?? 0);
      else g[k] += Number(r[k] ?? 0);
    }
    groups.set(name, g);
  }
  let out = [...groups.values()];
  if (spec.time) {
    out.sort((a, b) => a.name.localeCompare(b.name));
    if (spec.cumulative) {
      const running = Object.fromEntries(keys.map((k) => [k, 0]));
      out = out.map((g) => ({ ...g, ...Object.fromEntries(keys.map((k) => [spec.type === 'composed' ? `${k}Total` : k, (running[k] += g[k])])) }));
    }
    return out;
  }
  if (PARTS.includes(spec.type)) out = out.filter((g) => g[keys[0]] > 0);
  out.sort((a, b) => b[keys[0]] - a[keys[0]]);
  const limit = LIMIT[spec.type];
  if (out.length <= limit) return out;
  if (!['pie', 'donut'].includes(spec.type)) return out.slice(0, limit);
  return [...out.slice(0, limit), { name: others, rest: true, [keys[0]]: out.slice(limit).reduce((n, g) => n + g[keys[0]], 0) }];
}

/**
 * Widths that always fill their rows: one column on a phone, two on a tablet, and on a wide screen
 * a large tile beside a small one, then threes, with whatever is left sharing the last row.
 */
export function bentoSpans(count) {
  return Array.from({ length: count }, (_, i) => {
    const tablet = i === 0 || (i === count - 1 && (count - 1) % 2 === 1) ? '@2xl:col-span-12' : '@2xl:col-span-6';
    let wide = i === 0 ? (count === 1 ? '@5xl:col-span-12' : '@5xl:col-span-8') : '@5xl:col-span-4';
    const rest = count - 2;
    const inLastRow = i >= 2 && i >= 2 + rest - (rest % 3);
    if (inLastRow && rest % 3 === 1) wide = '@5xl:col-span-12';
    if (inLastRow && rest % 3 === 2) wide = '@5xl:col-span-6';
    return `col-span-1 ${tablet} ${wide}`;
  });
}
