import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, sum, today, ZERO } from '../utils/money.js';
import { nextNumbers } from './member.service.js';
import { ensureChart, post, reverse, systemAccount } from './posting.service.js';
import { referencesOf } from './ledger.service.js';
import { record } from './temple.service.js';

const fail = (message, code = 'INVALID_STATE', status = 409) => new AppError(status, code, message);
const invalid = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }]);
const isMoney = (a) => a.systemKey === 'CASH' || a.systemKey.startsWith('BANK:');

export async function createAccount(req) {
  const templeId = req.temple.id;
  await ensureChart(prisma, templeId);
  try {
    return await prisma.$transaction(async (tx) => {
      const account = await tx.account.create({ data: { ...req.body, templeId, systemKey: `CUSTOM:${randomUUID()}` } });
      await record(tx, req, 'account.create', 'account', account.id, null, account);
      return account;
    });
  } catch (error) {
    throw error.code === 'P2002' ? fail('That account code is already in use', 'CONFLICT') : error;
  }
}

/** Only an account the temple added, holding nothing and awaiting nothing, can be switched off. */
async function checkCanDeactivate(tx, account) {
  if (!account.systemKey.startsWith('CUSTOM:')) throw fail('The system posts to this account, so it stays active', 'ACCOUNT_SYSTEM');
  const { _sum } = await tx.journalEntryLine.aggregate({ where: { accountId: account.id }, _sum: { debit: true, credit: true } });
  if (!new Decimal(_sum.debit ?? 0).equals(_sum.credit ?? 0)) throw fail('This account still has a balance', 'ACCOUNT_HAS_BALANCE');
  const drafts = await tx.voucher.findMany({ where: { templeId: account.templeId, status: 'DRAFT' }, select: { lines: true } });
  if (drafts.some((v) => v.lines.some((l) => l.accountId === account.id))) throw fail('A voucher waiting for approval uses this account', 'ACCOUNT_IN_DRAFT');
}

export function updateAccount(req, id) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.account.findFirst({ where: { id, templeId: req.temple.id } });
    if (!before) throw notFoundError('Account');
    if (req.body.isActive === false && before.isActive) await checkCanDeactivate(tx, before);
    const after = await tx.account.update({ where: { id }, data: req.body });
    await record(tx, req, 'account.update', 'account', id, before, after);
    return after;
  });
}

// ---- vouchers ----
const PREFIX = { RECEIPT: 'RV', PAYMENT: 'PV', CONTRA: 'CV', JOURNAL: 'JV', OPENING: 'OB' };
const view = (v) => ({ ...v, date: fromDate(v.date), referenceDate: fromDate(v.referenceDate), amount: sum(v.lines.map((l) => new Decimal(l.debit ?? 0))) });

/** Each voucher type may only move money the way its name says. */
async function checkLines(tx, templeId, type, lines) {
  const accounts = await tx.account.findMany({ where: { templeId, book: 'TEMPLE', id: { in: lines.map((l) => l.accountId) } } });
  const out = lines.map((l) => {
    const account = accounts.find((a) => a.id === l.accountId);
    if (!account) throw invalid('lines', 'Unknown account');
    if (!account.isActive) throw invalid('lines', 'This account is inactive');
    if (Boolean(l.debit) === Boolean(l.credit)) throw invalid('lines', 'Each line needs either a debit or a credit');
    if (account.systemKey === 'PAYABLE' && type !== 'OPENING') throw invalid('lines', 'Expenses Payable changes only through expenses');
    return { account, accountId: l.accountId, debit: l.debit ?? null, credit: l.credit ?? null };
  });
  const debits = out.filter((l) => l.debit);
  const credits = out.filter((l) => l.credit);
  if (type === 'OPENING') {
    if (out.some((l) => ['INCOME', 'EXPENSE'].includes(l.account.type))) throw invalid('lines', 'Opening balances use asset, liability and fund accounts');
    // Whatever does not balance is the fund the temple started with.
    await ensureChart(tx, templeId);
    const fund = await systemAccount(tx, templeId, 'GENERAL_FUND');
    const gap = sum(debits.map((l) => l.debit)).minus(sum(credits.map((l) => l.credit)));
    if (!gap.isZero()) out.push({ accountId: fund, [gap.isPositive() ? 'credit' : 'debit']: gap.abs().toFixed(2) });
  } else {
    if (!sum(debits.map((l) => l.debit)).equals(sum(credits.map((l) => l.credit)))) throw invalid('lines', 'Debits and credits must be equal');
    const rule = {
      CONTRA: out.every((l) => isMoney(l.account)),
      RECEIPT: debits.every((l) => isMoney(l.account)) && !credits.some((l) => isMoney(l.account)),
      PAYMENT: credits.every((l) => isMoney(l.account)) && !debits.some((l) => isMoney(l.account)),
      JOURNAL: !out.some((l) => isMoney(l.account)),
    }[type];
    if (!rule) throw invalid('lines', 'These accounts do not fit this voucher type');
  }
  if (out.length < 2) throw invalid('lines', 'At least two lines are needed');
  return out.map(({ accountId, debit, credit }) => ({ accountId, debit: debit ?? undefined, credit: credit ?? undefined }));
}

const noSecondOpening = async (tx, templeId) => {
  if (await tx.voucher.count({ where: { templeId, type: 'OPENING', status: { in: ['DRAFT', 'POSTED'] } } })) {
    throw fail('Opening balances are already entered', 'CONFLICT');
  }
};

export function createVoucher(req) {
  const templeId = req.temple.id;
  const { type, date, narration, partyName, referenceNo, referenceDate } = req.body;
  return prisma.$transaction(async (tx) => {
    if (type === 'OPENING') await noSecondOpening(tx, templeId);
    const lines = await checkLines(tx, templeId, type, req.body.lines);
    const n = await nextNumbers(tx, templeId, `VCH-${type}`);
    const voucher = await tx.voucher.create({
      data: { templeId, type, date: toDate(date), narration, partyName, referenceNo, referenceDate: toDate(referenceDate), lines, createdBy: req.user.id, voucherNo: `${req.temple.code}-${PREFIX[type]}-${String(n).padStart(5, '0')}` },
    });
    await record(tx, req, 'voucher.create', 'voucher', voucher.id, null, voucher);
    return view(voucher);
  });
}

export async function listVouchers(templeId, { page, pageSize, status }) {
  const where = { templeId, status };
  const [rows, total, accounts] = await Promise.all([
    prisma.voucher.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.voucher.count({ where }),
    prisma.account.findMany({ where: { templeId }, select: { id: true, name: true, nameTa: true } }),
  ]);
  const names = new Map(accounts.map((a) => [a.id, a]));
  const users = await prisma.user.findMany({
    where: { id: { in: rows.flatMap((v) => [v.createdBy, v.approvedBy]).filter(Boolean) } }, select: { id: true, fullName: true },
  });
  const who = (id) => users.find((u) => u.id === id)?.fullName ?? null;
  return {
    data: rows.map((v) => ({ ...view(v), enteredBy: who(v.createdBy), approvedByName: who(v.approvedBy), lines: v.lines.map((l) => ({ ...l, name: names.get(l.accountId)?.name, nameTa: names.get(l.accountId)?.nameTa })) })),
    meta: { page, pageSize, total },
  };
}

async function find(tx, req, id) {
  const voucher = await tx.voucher.findFirst({ where: { id, templeId: req.temple.id } });
  if (!voucher) throw notFoundError('Voucher');
  return voucher;
}

async function move(tx, id, from, data) {
  const { count } = await tx.voucher.updateMany({ where: { id, status: from }, data });
  if (count !== 1) throw fail('This step is not allowed for the current status');
}

export function approveVoucher(req, id) {
  return prisma.$transaction(async (tx) => {
    const voucher = await find(tx, req, id);
    if (voucher.createdBy === req.user.id) throw fail('You cannot approve a voucher you entered', 'SAME_PERSON', 403);
    await move(tx, id, 'DRAFT', { approvedBy: req.user.id });
    const entry = await post(tx, req.temple, {
      date: fromDate(voucher.date), type: voucher.type, narration: `${voucher.voucherNo}: ${voucher.narration}`,
      sourceType: 'voucher', sourceId: id, createdBy: voucher.createdBy, approvedBy: req.user.id, postedBy: req.user.id, lines: voucher.lines,
    });
    await tx.voucher.update({ where: { id }, data: { status: 'POSTED', journalEntryId: entry.id } });
    await record(tx, req, 'voucher.approve', 'voucher', id, { status: 'DRAFT' }, { status: 'POSTED' });
  });
}

export function cancelVoucher(req, id) {
  return prisma.$transaction(async (tx) => {
    await find(tx, req, id);
    await move(tx, id, 'DRAFT', { status: 'CANCELLED', reason: req.body.reason });
    await record(tx, req, 'voucher.cancel', 'voucher', id, null, { reason: req.body.reason });
  });
}

export function reverseVoucher(req, id) {
  return prisma.$transaction(async (tx) => {
    const voucher = await find(tx, req, id);
    await move(tx, id, 'POSTED', { status: 'REVERSED', reason: req.body.reason });
    await reverse(tx, req.temple, voucher.journalEntryId, { narration: `Reversed ${voucher.voucherNo}: ${req.body.reason}`, userId: req.user.id });
    await record(tx, req, 'voucher.reverse', 'voucher', id, { status: 'POSTED' }, { reason: req.body.reason });
  });
}

// ---- reconciliation ----
async function moneyAccount(templeId, systemKey) {
  const account = await prisma.account.findUnique({ where: { templeId_systemKey: { templeId, systemKey } } });
  return account?.id ?? null;
}

async function bankLines(templeId, bankAccountId, upTo) {
  const bank = await prisma.templeBankAccount.findFirst({ where: { id: bankAccountId, templeId } });
  if (!bank) throw notFoundError('Bank account');
  const accountId = await moneyAccount(templeId, `BANK:${bank.id}`);
  if (!accountId) return [];
  const lines = await prisma.journalEntryLine.findMany({
    where: { templeId, accountId, entry: { date: { lte: toDate(upTo) } } },
    include: { entry: { select: { date: true, narration: true, sourceType: true, sourceId: true } } },
    orderBy: { entry: { date: 'asc' } },
  });
  const cleared = await prisma.bankClearing.findMany({ where: { lineId: { in: lines.map((l) => l.id) } } });
  const on = new Map(cleared.map((c) => [c.lineId, c.clearedOn]));
  const references = await referencesOf(templeId, lines.map((l) => l.entry));
  return lines.map((l) => ({
    reference: references.get(l.entry.sourceId) ?? null,
    id: l.id, date: fromDate(l.entry.date), narration: l.entry.narration, debit: l.debit, credit: l.credit,
    clearedOn: fromDate(on.get(l.id) ?? null),
  }));
}

async function withNames(history) {
  const users = await prisma.user.findMany({ where: { id: { in: history.map((h) => h.createdBy) } }, select: { id: true, fullName: true } });
  return history.map((h) => ({ ...h, statementDate: fromDate(h.statementDate), reconciledBy: users.find((u) => u.id === h.createdBy)?.fullName ?? null }));
}

/** Book balance adjusted for what the bank has not yet shown. */
export async function reconciliation(templeId, { bankAccountId, date }) {
  const lines = await bankLines(templeId, bankAccountId, date);
  const open = lines.filter((l) => !l.clearedOn || l.clearedOn > date);
  const book = sum(lines.map((l) => l.debit.minus(l.credit)));
  const notCredited = sum(open.map((l) => l.debit));
  const notPresented = sum(open.map((l) => l.credit));
  const history = await prisma.bankReconciliation.findMany({ where: { templeId, bankAccountId }, orderBy: { statementDate: 'desc' }, take: 12 });
  return {
    lines, book, notCredited, notPresented, expected: book.minus(notCredited).plus(notPresented),
    history: await withNames(history),
  };
}

export function clearLine(req, lineId) {
  const templeId = req.temple.id;
  const { clearedOn } = req.body;
  return prisma.$transaction(async (tx) => {
    const line = await tx.journalEntryLine.findFirst({ where: { id: lineId, templeId }, include: { account: true, entry: true } });
    if (!line || !line.account.systemKey.startsWith('BANK:')) throw notFoundError('Bank entry');
    if (clearedOn) {
      if (clearedOn < fromDate(line.entry.date)) throw invalid('clearedOn', 'Before the entry date');
      await tx.bankClearing.upsert({
        where: { lineId }, create: { templeId, lineId, clearedOn: toDate(clearedOn), createdBy: req.user.id }, update: { clearedOn: toDate(clearedOn) },
      });
    } else await tx.bankClearing.deleteMany({ where: { lineId, templeId } });
    await record(tx, req, 'bank.clear', 'journal_line', lineId, null, { clearedOn: clearedOn ?? null });
  });
}

/** Saved only when the statement agrees with the books. */
export async function saveReconciliation(req) {
  const { bankAccountId, date, statementBalance, statementRef, remarks } = req.body;
  const r = await reconciliation(req.temple.id, { bankAccountId, date });
  const difference = new Decimal(statementBalance).minus(r.expected);
  if (!difference.isZero()) throw fail(`The statement differs from the books by ${difference}`, 'NOT_RECONCILED');
  return prisma.$transaction(async (tx) => {
    const row = await tx.bankReconciliation.create({
      data: {
        templeId: req.temple.id, bankAccountId, statementDate: toDate(date), statementBalance, bookBalance: r.book,
        statementRef, remarks, notCredited: r.notCredited, notPresented: r.notPresented, createdBy: req.user.id,
      },
    });
    await record(tx, req, 'bank.reconcile', 'bank_reconciliation', row.id, null, { date, statementBalance });
    return row;
  });
}

export async function listCashCounts(templeId) {
  const rows = await prisma.cashCount.findMany({ where: { templeId }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map((c) => ({ ...c, date: fromDate(c.date), difference: c.counted.minus(c.bookBalance) }));
}

export async function saveCashCount(req) {
  const templeId = req.temple.id;
  const { date, counted, note } = req.body;
  const accountId = await moneyAccount(templeId, 'CASH');
  const t = accountId
    ? (await prisma.journalEntryLine.aggregate({ where: { templeId, accountId, entry: { date: { lte: toDate(date) } } }, _sum: { debit: true, credit: true } }))._sum
    : null;
  const book = t?.debit ? t.debit.minus(t.credit) : ZERO;
  if (!book.equals(counted) && !note) throw invalid('note', 'Explain the difference');
  return prisma.$transaction(async (tx) => {
    const row = await tx.cashCount.create({ data: { templeId, date: toDate(date), counted, bookBalance: book, note, createdBy: req.user.id } });
    await record(tx, req, 'cash.count', 'cash_count', row.id, null, { date, counted, book });
    return row;
  });
}

// ---- financial years ----
export async function listYears(templeId) {
  const rows = await prisma.financialYear.findMany({ where: { templeId }, orderBy: { startDate: 'desc' } });
  return rows.map((y) => ({ ...y, startDate: fromDate(y.startDate), endDate: fromDate(y.endDate) }));
}

/**
 * Moves the year's income and spending into the General Fund and locks the year.
 * It cannot be undone, so nothing may still be waiting to be posted.
 */
export function closeYear(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM financial_years WHERE id = ${id}::uuid AND temple_id = ${templeId}::uuid FOR UPDATE`;
    const year = await tx.financialYear.findFirst({ where: { id, templeId } });
    if (!year) throw notFoundError('Financial year');
    if (year.status !== 'OPEN') throw fail('Already closed');
    if (fromDate(year.endDate) >= today()) throw fail('The year has not ended yet');
    if (await tx.financialYear.count({ where: { templeId, status: 'OPEN', startDate: { lt: year.startDate } } })) throw fail('Close earlier years first');
    const range = { gte: year.startDate, lte: year.endDate };
    const waiting = await Promise.all([
      tx.voucher.count({ where: { templeId, status: 'DRAFT', date: range } }),
      tx.expense.count({ where: { templeId, status: { in: ['DRAFT', 'SUBMITTED'] }, date: range } }),
      tx.hundiCollection.count({ where: { templeId, status: { in: ['DRAFT', 'COUNTED', 'VERIFIED'] }, businessDate: range } }),
    ]);
    if (waiting.some(Boolean)) throw fail('Vouchers, expenses or Hundi counts of this year are still waiting', 'YEAR_PENDING');

    const accounts = await tx.account.findMany({ where: { templeId, book: 'TEMPLE', type: { in: ['INCOME', 'EXPENSE'] } } });
    const totals = await tx.journalEntryLine.groupBy({
      by: ['accountId'],
      where: { templeId, accountId: { in: accounts.map((a) => a.id) }, entry: { date: range, type: { not: 'CLOSING' } } },
      _sum: { debit: true, credit: true },
    });
    const lines = totals
      .map((t) => ({ accountId: t.accountId, net: t._sum.credit.minus(t._sum.debit) }))
      .filter((t) => !t.net.isZero())
      .map((t) => ({ accountId: t.accountId, [t.net.isPositive() ? 'debit' : 'credit']: t.net.abs() }));
    const surplus = sum(totals.map((t) => t._sum.credit.minus(t._sum.debit)));
    if (!surplus.isZero()) {
      lines.push({ accountId: await systemAccount(tx, templeId, 'GENERAL_FUND'), [surplus.isPositive() ? 'credit' : 'debit']: surplus.abs() });
    }
    if (lines.length) {
      await post(tx, req.temple, {
        date: fromDate(year.endDate), type: 'CLOSING', narration: `Closing ${year.label}`, sourceType: 'financial_year', sourceId: id, createdBy: req.user.id, lines,
      });
    }
    await tx.financialYear.update({ where: { id }, data: { status: 'CLOSED' } });
    await record(tx, req, 'year.close', 'financial_year', id, { status: 'OPEN' }, { status: 'CLOSED', surplus });
    return { surplus };
  });
}
