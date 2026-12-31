import { CHART, CHIT_CHART } from '../constants/accounts.js';
import { AppError } from '../utils/http.js';
import { sum, today } from '../utils/money.js';
import { toDate } from '../utils/data.js';
import { nextNumbers } from './member.service.js';

// The only code that writes journal entries. Always call it with a transaction client.

const pad = (n) => String(n).padStart(2, '0');

export function yearFor(startMonth, date) {
  const [y, m] = date.split('-').map(Number);
  const start = m >= startMonth ? y : y - 1;
  const endYear = startMonth === 1 ? start : start + 1;
  const endMonth = startMonth === 1 ? 12 : startMonth - 1;
  const last = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
  return {
    label: startMonth === 1 ? String(start) : `${start}-${pad((start + 1) % 100)}`,
    startDate: toDate(`${start}-${pad(startMonth)}-01`),
    endDate: toDate(`${endYear}-${pad(endMonth)}-${pad(last)}`),
  };
}

export async function openYear(tx, temple, date) {
  const year = yearFor(temple.fyStartMonth, date);
  await tx.financialYear.createMany({ data: [{ ...year, templeId: temple.id }], skipDuplicates: true });
  const found = await tx.financialYear.findUnique({ where: { templeId_label: { templeId: temple.id, label: year.label } } });
  if (found.status !== 'OPEN') throw new AppError(409, 'YEAR_CLOSED', `Financial year ${found.label} is closed`);
  return found;
}

async function ensureAccount(tx, templeId, systemKey, [code, name, nameTa, type], book = 'TEMPLE') {
  await tx.account.createMany({ data: [{ templeId, systemKey, code, name, nameTa, type, book }], skipDuplicates: true });
  return tx.account.findUnique({ where: { templeId_systemKey: { templeId, systemKey } } });
}

export const ensureChart = async (tx, templeId) => {
  await tx.account.createMany({
    data: Object.entries(CHART).map(([systemKey, [code, name, nameTa, type]]) => ({ templeId, systemKey, code, name, nameTa, type })),
    skipDuplicates: true,
  });
};

export const systemAccount = async (tx, templeId, key) =>
  (await ensureAccount(tx, templeId, key, CHART[key] ?? CHIT_CHART[key], CHIT_CHART[key] ? 'CHIT' : 'TEMPLE')).id;

/** Ledger account of one temple bank account, created on first use. */
export async function bankLedger(tx, templeId, bankAccountId, book = 'TEMPLE') {
  const bank = await tx.templeBankAccount.findFirst({ where: { id: bankAccountId ?? '00000000-0000-0000-0000-000000000000', templeId, isActive: true, isChit: book === 'CHIT' } });
  if (!bank) throw new AppError(400, 'VALIDATION_ERROR', 'Choose an active bank account', [{ field: 'bankAccountId', message: 'Required' }]);
  const account = await ensureAccount(tx, templeId, `BANK:${bank.id}`, [
    `11-${bank.id.slice(0, 8)}`,
    `${bank.bankName} ••••${bank.accountNumber.slice(-4)}`,
    null,
    'ASSET',
  ], book);
  return account.id;
}

/** Each expense category has its own ledger account, created on first use. */
export async function categoryAccount(tx, templeId, categoryId) {
  const category = await tx.expenseCategory.findFirst({ where: { id: categoryId, templeId } });
  const account = await ensureAccount(tx, templeId, `EXP:${category.id}`, [`51-${category.id.slice(0, 8)}`, category.name, category.nameTa, 'EXPENSE']);
  return account.id;
}

export async function post(tx, temple, { id, date, type, narration, sourceType, sourceId, lines, createdBy, approvedBy, postedBy, reversalOfId, book = 'TEMPLE' }) {
  const used = lines.filter((l) => !sum([l.debit, l.credit]).isZero());
  const debit = sum(used.map((l) => l.debit));
  if (used.length < 2 || !debit.equals(sum(used.map((l) => l.credit)))) throw new Error('Unbalanced journal entry');
  const year = await openYear(tx, temple, date);
  const entry = await tx.journalEntry.create({
    data: {
      id, book, templeId: temple.id, financialYearId: year.id, date: toDate(date), type, narration, sourceType, sourceId,
      createdBy, approvedBy, postedBy: postedBy ?? createdBy, reversalOfId,
      entryNo: await nextNumbers(tx, temple.id, `JE-${year.label}`),
    },
    select: { id: true, financialYearId: true },
  });
  await tx.journalEntryLine.createMany({
    data: used.map((l) => ({ templeId: temple.id, entryId: entry.id, accountId: l.accountId, fundId: l.fundId, debit: l.debit ?? 0, credit: l.credit ?? 0 })),
  });
  return entry;
}

/** A new entry with debits and credits swapped. An entry can be reversed once. */
export async function reverse(tx, temple, entryId, { narration, userId }) {
  const original = await tx.journalEntry.findFirst({
    where: { id: entryId, templeId: temple.id },
    select: { id: true, book: true, sourceType: true, sourceId: true, lines: true },
  });
  return post(tx, temple, {
    date: today(), type: 'REVERSAL', book: original.book, narration, sourceType: original.sourceType, sourceId: original.sourceId,
    createdBy: userId, reversalOfId: original.id,
    lines: original.lines.map((l) => ({ accountId: l.accountId, fundId: l.fundId, debit: l.credit, credit: l.debit })),
  });
}

/** Creates any missing system, cash and bank ledger accounts of a temple. */
export async function ensureLedgers(tx, templeId) {
  await ensureChart(tx, templeId);
  const banks = await tx.templeBankAccount.findMany({ where: { templeId, isActive: true }, select: { id: true, isChit: true } });
  for (const b of banks) await bankLedger(tx, templeId, b.id, b.isChit ? 'CHIT' : 'TEMPLE');
}
