import { prisma } from '../config/db.js';
import { fromDate, toDate } from '../utils/data.js';
import { sum, today, ZERO } from '../utils/money.js';
import { chitGroups } from './report.more.js';
import { listSubscriptions } from './sandha.service.js';
import { yearFor } from './posting.service.js';

/** The records behind a dashboard figure or chart. `total` covers all of them; `rows` is capped. */
const LIMIT = 200;

const monthRange = (year, month) => {
  if (!month) return { gte: year.startDate, lte: year.endDate };
  const start = toDate(`${month}-01`);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { gte: start > year.startDate ? start : year.startDate, lte: end < year.endDate ? end : year.endDate };
};

const result = (rows) => ({ count: rows.length, total: sum(rows.map((r) => r.amount)), rows: rows.slice(0, LIMIT) });

async function ledgerLines(templeId, where) {
  const lines = await prisma.journalEntryLine.findMany({
    where: { templeId, ...where },
    select: { debit: true, credit: true, account: { select: { name: true, type: true } }, entry: { select: { date: true, narration: true } } },
    orderBy: { entry: { date: 'desc' } },
  });
  return lines.map((l) => ({
    type: l.account.type,
    title: l.entry.narration,
    sub: `${fromDate(l.entry.date)} · ${l.account.name}`,
    amount: l.account.type === 'INCOME' ? l.credit.minus(l.debit) : l.debit.minus(l.credit),
  }));
}

async function ledger(temple, year, kind, { month, key }) {
  const types = kind === 'surplus' ? ['INCOME', 'EXPENSE'] : [kind.toUpperCase()];
  const rows = await ledgerLines(temple.id, {
    accountId: key,
    account: { type: { in: types }, book: 'TEMPLE' },
    entry: { book: 'TEMPLE', type: { not: 'CLOSING' }, date: monthRange(year, month) },
  });
  // In a surplus, spending takes away.
  return result(rows.map(({ type, ...r }) => (kind === 'surplus' && type === 'EXPENSE' ? { ...r, amount: r.amount.negated() } : r)));
}

async function money(temple, kind) {
  const rows = await ledgerLines(temple.id, {
    account: { book: 'TEMPLE', systemKey: kind === 'cash' ? 'CASH' : { startsWith: 'BANK:' } },
    entry: { book: 'TEMPLE' },
  });
  return result(rows.map(({ type, ...r }) => r));
}

async function receipts(temple, year, { month, key }, extra) {
  const rows = await prisma.receipt.findMany({
    where: { templeId: temple.id, status: 'ISSUED', date: monthRange(year, month), ...extra(key) },
    orderBy: [{ date: 'desc' }, { number: 'desc' }],
  });
  return result(rows.map((r) => ({ title: r.payerName, sub: `${r.receiptNo} · ${fromDate(r.date)}`, amount: r.amount, method: r.method })));
}

const KINDS = {
  income: (t, y, q) => ledger(t, y, 'income', q),
  expense: (t, y, q) => ledger(t, y, 'expense', q),
  surplus: (t, y, q) => ledger(t, y, 'surplus', q),
  cash: (t) => money(t, 'cash'),
  bank: (t) => money(t, 'bank'),
  donations: (t, y, q) => receipts(t, y, q, () => ({ series: 'DON' })),
  collections: (t, y, q) => receipts(t, y, q, (series) => ({ series })),
  method: (t, y, q) => receipts(t, y, q, (method) => ({ method })),
  async sandha(temple) {
    const rows = await listSubscriptions({ temple }, { pendingOnly: true });
    return result(rows.map((r) => ({ title: r.payerName, sub: `${r.payerCode} · ${r.name}`, amount: r.due })).sort((a, b) => b.amount.minus(a.amount).toNumber()));
  },
  async chit(temple) {
    const groups = await chitGroups(temple.id);
    return result(groups.filter((g) => !g.outstanding.isZero()).map((g) => ({ title: g.name, sub: g.status, amount: g.outstanding })));
  },
  async category(temple, year, { key }) {
    const rows = await prisma.expense.findMany({
      where: { templeId: temple.id, categoryId: key, status: { in: ['APPROVED', 'PAID'] }, date: monthRange(year) },
      orderBy: { date: 'desc' },
    });
    return result(rows.map((r) => ({ title: r.payeeName, sub: `${r.refNo} · ${fromDate(r.date)} · ${r.description}`, amount: r.amount })));
  },
  async festival(temple, year, { key }) {
    if (!key) return result([]);
    const where = { templeId: temple.id, festivalId: key };
    const [income, spending] = await Promise.all([
      prisma.receipt.findMany({ where: { ...where, status: 'ISSUED' }, orderBy: { date: 'desc' } }),
      prisma.expense.findMany({ where: { ...where, status: { in: ['APPROVED', 'PAID'] } }, orderBy: { date: 'desc' } }),
    ]);
    return result([
      ...income.map((r) => ({ title: r.payerName, sub: `${r.receiptNo} · ${fromDate(r.date)}`, amount: r.amount })),
      ...spending.map((r) => ({ title: r.payeeName, sub: `${r.refNo} · ${fromDate(r.date)}`, amount: ZERO.minus(r.amount) })),
    ]);
  },
};

export const DRILL_KINDS = Object.keys(KINDS);

export function drillDown(temple, { kind, ...query }) {
  return KINDS[kind](temple, yearFor(temple.fyStartMonth, today()), query);
}
