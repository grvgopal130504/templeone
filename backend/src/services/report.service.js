import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { sum, today, ZERO } from '../utils/money.js';
import { MORE_REPORTS } from './report.more.js';
import { yearFor , ensureLedgers } from './posting.service.js';
import { referencesOf } from './ledger.service.js';

// Every report is { columns, rows, totals }, so the screen and the exports are written once.

export const col = (key, label, labelTa, money = false) => ({ key, label, labelTa, money });
const DATE = col('date', 'Date', 'தேதி');
const AMOUNT = col('amount', 'Amount', 'தொகை', true);
const ACCOUNT = col('account', 'Account', 'கணக்கு');
const DEBIT = col('debit', 'Debit', 'பற்று', true);
const CREDIT = col('credit', 'Credit', 'வரவு', true);
const BALANCE = col('balance', 'Balance', 'இருப்பு', true);
export const columns = { DATE, AMOUNT, ACCOUNT, DEBIT, CREDIT, BALANCE };

const total = (rows, keys) => Object.fromEntries(keys.map((k) => [k, sum(rows.map((r) => r[k]))]));
const debitSide = (type) => type === 'ASSET' || type === 'EXPENSE';
const yearStart = (temple, date) => fromDate(yearFor(temple.fyStartMonth, date).startDate);

/** Debit and credit totals per account for lines matching `entry`. */
async function sums(temple, book, entry) {
  const [accounts, totals] = await Promise.all([
    prisma.account.findMany({ where: { templeId: temple.id, book }, orderBy: { code: 'asc' } }),
    prisma.journalEntryLine.groupBy({ by: ['accountId'], where: { templeId: temple.id, entry: { book, ...entry } }, _sum: { debit: true, credit: true } }),
  ]);
  return accounts.map((a) => {
    const t = totals.find((x) => x.accountId === a.id)?._sum;
    return { ...a, debit: t?.debit ?? ZERO, credit: t?.credit ?? ZERO };
  });
}

export async function ledger(temple, account, from, to) {
  const where = (date) => ({ templeId: temple.id, accountId: account.id, entry: { date } });
  const [before, lines] = await Promise.all([
    prisma.journalEntryLine.aggregate({ where: where({ lt: toDate(from) }), _sum: { debit: true, credit: true } }),
    prisma.journalEntryLine.findMany({
      where: where({ gte: toDate(from), lte: toDate(to) }),
      include: { entry: { select: { date: true, narration: true, entryNo: true, postedAt: true, sourceType: true, sourceId: true } } },
      orderBy: [{ entry: { date: 'asc' } }, { entry: { postedAt: 'asc' } }],
      take: 5000,
    }),
  ]);
  const signed = (debit, credit) => (debitSide(account.type) ? debit.minus(credit) : credit.minus(debit));
  let balance = signed(before._sum.debit ?? ZERO, before._sum.credit ?? ZERO);
  const rows = [{ date: from, narration: 'Opening balance', debit: ZERO, credit: ZERO, balance }];
  const references = await referencesOf(temple.id, lines.map((l) => l.entry));
  for (const l of lines) {
    balance = balance.plus(signed(l.debit, l.credit));
    rows.push({ date: fromDate(l.entry.date), narration: l.entry.narration, reference: references.get(l.entry.sourceId), debit: l.debit, credit: l.credit, balance });
  }
  return {
    columns: [DATE, col('narration', 'Narration', 'விவரம்'), col('reference', 'Cheque / UPI / bill no', 'காசோலை / UPI / பில் எண்'), DEBIT, CREDIT, BALANCE],
    rows,
    totals: { ...total(rows, ['debit', 'credit']), balance },
    subtitle: account.name,
  };
}

async function accountBy(temple, where) {
  await ensureLedgers(prisma, temple.id);
  const account = await prisma.account.findFirst({ where: { templeId: temple.id, ...where } });
  if (!account) throw notFoundError('Account');
  return account;
}

const need = (value, field) => {
  if (!value) throw new AppError(400, 'VALIDATION_ERROR', `Choose ${field}`, [{ field, message: 'Required' }]);
  return value;
};

/** Every entry line of the income or the expense accounts, one section after another. */
const typeLedger = (type) => async (temple, { to = today(), from = yearStart(temple, to) }) => {
  const lines = await prisma.journalEntryLine.findMany({
    where: { templeId: temple.id, account: { type, book: 'TEMPLE' }, entry: { date: { gte: toDate(from), lte: toDate(to) }, type: { not: 'CLOSING' } } },
    include: { account: { select: { code: true, name: true } }, entry: { select: { date: true, entryNo: true, narration: true } } },
    orderBy: [{ account: { code: 'asc' } }, { entry: { date: 'asc' } }],
    take: 10000,
  });
  const rows = lines.map((l) => ({ account: l.account.name, date: fromDate(l.entry.date), entryNo: l.entry.entryNo, narration: l.entry.narration, debit: l.debit, credit: l.credit }));
  return {
    columns: [ACCOUNT, col('date', 'Date', 'தேதி'), col('entryNo', 'Entry', 'பதிவு'), col('narration', 'Details', 'விவரம்'), DEBIT, CREDIT],
    rows,
    totals: total(rows, ['debit', 'credit']),
  };
};

export async function trialBalance(temple, { to = today(), book = 'TEMPLE' }) {
  const rows = (await sums(temple, book, { date: { lte: toDate(to) } }))
    .map((a) => {
      const net = a.debit.minus(a.credit);
      return { code: a.code, account: a.name, debit: net.isPositive() ? net : ZERO, credit: net.isNegative() ? net.abs() : ZERO };
    })
    .filter((r) => !r.debit.isZero() || !r.credit.isZero());
  return { columns: [col('code', 'Code', 'குறியீடு'), ACCOUNT, DEBIT, CREDIT], rows, totals: total(rows, ['debit', 'credit']) };
}

export async function incomeExpenditure(temple, { to = today(), from = yearStart(temple, to) }) {
  const accounts = await sums(temple, 'TEMPLE', { date: { gte: toDate(from), lte: toDate(to) }, type: { not: 'CLOSING' } });
  const section = (type, group, sign) => accounts
    .filter((a) => a.type === type)
    .map((a) => ({ group, account: a.name, amount: sign === 1 ? a.credit.minus(a.debit) : a.debit.minus(a.credit) }))
    .filter((r) => !r.amount.isZero());
  const income = section('INCOME', 'Income', 1);
  const spending = section('EXPENSE', 'Expenditure', -1);
  const surplus = sum(income.map((r) => r.amount)).minus(sum(spending.map((r) => r.amount)));
  return {
    columns: [col('group', 'Section', 'பிரிவு'), ACCOUNT, AMOUNT],
    rows: [
      ...income, { group: 'Income', account: 'Total income', amount: sum(income.map((r) => r.amount)) },
      ...spending, { group: 'Expenditure', account: 'Total expenditure', amount: sum(spending.map((r) => r.amount)) },
    ],
    totals: { account: surplus.isNegative() ? 'Deficit' : 'Surplus', amount: surplus },
  };
}

export async function balanceSheet(temple, { to = today() }) {
  const accounts = await sums(temple, 'TEMPLE', { date: { lte: toDate(to) } });
  const section = (type, group) => accounts
    .filter((a) => a.type === type)
    .map((a) => ({ group, account: a.name, amount: type === 'ASSET' ? a.debit.minus(a.credit) : a.credit.minus(a.debit) }))
    .filter((r) => !r.amount.isZero());
  // Income less spending not yet closed into the General Fund.
  const unclosed = sum(accounts.filter((a) => a.type === 'INCOME' || a.type === 'EXPENSE').map((a) => a.credit.minus(a.debit)));
  const assets = section('ASSET', 'Assets');
  const owed = [...section('LIABILITY', 'Liabilities'), ...section('EQUITY', 'Funds')];
  if (!unclosed.isZero()) owed.push({ group: 'Funds', account: 'Surplus not yet closed', amount: unclosed });
  return {
    columns: [col('group', 'Section', 'பிரிவு'), ACCOUNT, AMOUNT],
    rows: [
      ...assets, { group: 'Assets', account: 'Total assets', amount: sum(assets.map((r) => r.amount)) },
      ...owed, { group: 'Liabilities and funds', account: 'Total liabilities and funds', amount: sum(owed.map((r) => r.amount)) },
    ],
    totals: {},
  };
}

/** key → who may see it, its title, the filters it takes and how to build it. */
export const REPORTS = {
  ...MORE_REPORTS,
  'income-ledger': { permission: 'account:read', title: ['Income ledger', 'வருமானப் பேரேடு'], params: ['from', 'to'], run: typeLedger('INCOME') },
  'expense-ledger': { permission: 'account:read', title: ['Expense ledger', 'செலவுப் பேரேடு'], params: ['from', 'to'], run: typeLedger('EXPENSE') },
  'trial-balance': { permission: 'account:read', title: ['Trial balance', 'இருப்பாய்வு'], params: ['to'], run: trialBalance },
  'income-expenditure': { permission: 'account:read', title: ['Income and expenditure', 'வருமானச் செலவுக் கணக்கு'], params: ['from', 'to'], run: incomeExpenditure },
  'balance-sheet': { permission: 'account:read', title: ['Balance sheet', 'ஐந்தொகை'], params: ['to'], run: balanceSheet },
  'general-ledger': {
    permission: 'account:read', title: ['General ledger', 'பேரேடு'], params: ['accountId', 'from', 'to'],
    run: async (temple, q) => ledger(temple, await accountBy(temple, { id: need(q.accountId, 'accountId') }), q.from ?? yearStart(temple, q.to ?? today()), q.to ?? today()),
  },
  'cash-book': {
    permission: 'account:read', title: ['Cash book', 'ரொக்கப் புத்தகம்'], params: ['from', 'to'],
    run: async (temple, q) => ledger(temple, await accountBy(temple, { systemKey: 'CASH' }), q.from ?? yearStart(temple, q.to ?? today()), q.to ?? today()),
  },
  'bank-book': {
    permission: 'account:read', title: ['Bank book', 'வங்கிப் புத்தகம்'], params: ['bankAccountId', 'from', 'to'],
    run: async (temple, q) =>
      ledger(temple, await accountBy(temple, { systemKey: `BANK:${need(q.bankAccountId, 'bankAccountId')}` }), q.from ?? yearStart(temple, q.to ?? today()), q.to ?? today()),
  },
};
