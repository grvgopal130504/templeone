import { prisma } from '../config/db.js';
import { fromDate } from '../utils/data.js';
import { ensureChart } from './posting.service.js';

export async function accountBalances(templeId, book = 'TEMPLE') {
  if (book === 'TEMPLE') await ensureChart(prisma, templeId);
  const [accounts, totals] = await Promise.all([
    prisma.account.findMany({ where: { templeId, book }, orderBy: { code: 'asc' } }),
    prisma.journalEntryLine.groupBy({ by: ['accountId'], where: { templeId }, _sum: { debit: true, credit: true } }),
  ]);
  return accounts.map((a) => {
    const t = totals.find((x) => x.accountId === a.id)?._sum;
    const debitSide = a.type === 'ASSET' || a.type === 'EXPENSE';
    const balance = t ? (debitSide ? t.debit.minus(t.credit) : t.credit.minus(t.debit)) : '0';
    return { id: a.id, code: a.code, name: a.name, nameTa: a.nameTa, type: a.type, debit: t?.debit ?? '0', credit: t?.credit ?? '0', balance };
  });
}

export async function journal(templeId, { page, pageSize }, book = 'TEMPLE') {
  const [rows, total] = await Promise.all([
    prisma.journalEntry.findMany({
      where: { templeId, book },
      select: {
        id: true, entryNo: true, date: true, type: true, narration: true, reversalOfId: true,
        lines: { select: { debit: true, credit: true, account: { select: { name: true, nameTa: true } } }, orderBy: { debit: 'desc' } },
      },
      orderBy: [{ postedAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.journalEntry.count({ where: { templeId, book } }),
  ]);
  return { data: rows.map((r) => ({ ...r, date: fromDate(r.date) })), meta: { page, pageSize, total } };
}
