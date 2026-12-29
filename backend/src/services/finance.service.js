import { prisma } from '../config/db.js';
import { fromDate, toDate } from '../utils/data.js';
import { sum, today, ZERO } from '../utils/money.js';
import { chitGroups } from './report.more.js';
import { listSubscriptions } from './sandha.service.js';
import { yearFor } from './posting.service.js';

/** Live figures for one temple, from the temple books. Chit money is shown apart. */
export async function templeDashboard(temple) {
  const templeId = temple.id;
  const year = yearFor(temple.fyStartMonth, today());
  const [accounts, lines, balances, receipts, members, active, plans, chit] = await Promise.all([
    prisma.account.findMany({ where: { templeId, book: 'TEMPLE' } }),
    prisma.journalEntryLine.findMany({
      where: { templeId, account: { type: { in: ['INCOME', 'EXPENSE'] } }, entry: { book: 'TEMPLE', type: { not: 'CLOSING' }, date: { gte: year.startDate, lte: year.endDate } } },
      select: { accountId: true, debit: true, credit: true, entry: { select: { date: true } } },
    }),
    prisma.journalEntryLine.groupBy({ by: ['accountId'], where: { templeId, entry: { book: 'TEMPLE' } }, _sum: { debit: true, credit: true } }),
    prisma.receipt.findMany({
      where: { templeId, status: 'ISSUED', date: { gte: year.startDate, lte: year.endDate } },
      select: { amount: true, date: true, series: true, category: true, festivalId: true },
    }),
    prisma.member.count({ where: { templeId } }),
    prisma.member.count({ where: { templeId, status: 'ACTIVE' } }),
    listSubscriptions({ temple }, { pendingOnly: true }),
    chitGroups(templeId),
  ]);
  const account = new Map(accounts.map((a) => [a.id, a]));
  const balanceWhere = (test) =>
    sum(balances.filter((b) => account.has(b.accountId) && test(account.get(b.accountId))).map((b) => b._sum.debit.minus(b._sum.credit)));

  const months = [];
  for (let d = new Date(year.startDate); d <= toDate(today()) && d <= year.endDate; d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push({ month: fromDate(d).slice(0, 7), income: ZERO, expense: ZERO, collections: ZERO });
  }
  const at = (date) => months.find((m) => m.month === fromDate(date).slice(0, 7));
  const byCategory = new Map();
  let income = ZERO;
  let expense = ZERO;
  for (const l of lines) {
    const a = account.get(l.accountId);
    const value = a.type === 'INCOME' ? l.credit.minus(l.debit) : l.debit.minus(l.credit);
    if (a.type === 'INCOME') income = income.plus(value);
    else {
      expense = expense.plus(value);
      byCategory.set(a.name, (byCategory.get(a.name) ?? ZERO).plus(value));
    }
    const month = at(l.entry.date);
    if (month) month[a.type === 'INCOME' ? 'income' : 'expense'] = month[a.type === 'INCOME' ? 'income' : 'expense'].plus(value);
  }
  for (const r of receipts) {
    const month = at(r.date);
    if (month) month.collections = month.collections.plus(r.amount);
  }
  return {
    year: year.label,
    figures: {
      income, expense, surplus: income.minus(expense),
      cash: balanceWhere((a) => a.systemKey === 'CASH'),
      bank: balanceWhere((a) => a.systemKey.startsWith('BANK:')),
      sandhaDue: sum(plans.map((p) => p.due)),
      donations: sum(receipts.filter((r) => r.series === 'DON').map((r) => r.amount)),
      festivalCollections: sum(receipts.filter((r) => r.festivalId || r.category === 'FESTIVAL').map((r) => r.amount)),
      chitOutstanding: sum(chit.map((g) => g.outstanding)),
    },
    members: { total: members, active },
    months,
    categories: [...byCategory].map(([name, amount]) => ({ name, amount })).filter((c) => !c.amount.isZero()).sort((a, b) => b.amount.minus(a.amount).toNumber()),
  };
}
