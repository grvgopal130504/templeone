import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, sum, today, ZERO } from '../utils/money.js';
import { openYear, yearFor } from './posting.service.js';
import { listCategories } from './expense.service.js';
import { record } from './temple.service.js';

const findBudget = (templeId, label, db = prisma) =>
  db.budget.findFirst({ where: { templeId, financialYear: { label } }, include: { lines: true } });

/** Actual spending per category, read from the ledger so it always matches the books. */
async function actuals(templeId, year) {
  const [accounts, totals] = await Promise.all([
    prisma.account.findMany({ where: { templeId, systemKey: { startsWith: 'EXP:' } }, select: { id: true, systemKey: true } }),
    prisma.journalEntryLine.groupBy({
      by: ['accountId'],
      // Year-end closing empties the expense accounts, so it is not spending.
      where: { templeId, entry: { date: { gte: year.startDate, lte: year.endDate }, type: { not: 'CLOSING' } } },
      _sum: { debit: true, credit: true },
    }),
  ]);
  return new Map(accounts.map((a) => {
    const t = totals.find((x) => x.accountId === a.id)?._sum;
    return [a.systemKey.slice(4), t ? t.debit.minus(t.credit) : ZERO];
  }));
}

export async function getBudget(temple, date = today()) {
  const year = yearFor(temple.fyStartMonth, date);
  const previous = yearFor(temple.fyStartMonth, fromDate(new Date(year.startDate.getTime() - 86_400_000)));
  const [categories, budget, spent, waiting, before] = await Promise.all([
    listCategories(temple.id),
    findBudget(temple.id, year.label),
    actuals(temple.id, year),
    prisma.expense.groupBy({
      by: ['categoryId'],
      where: { templeId: temple.id, status: 'SUBMITTED', date: { gte: year.startDate, lte: year.endDate } },
      _sum: { amount: true },
    }),
    actuals(temple.id, previous),
  ]);
  const lines = categories
    .map((c) => {
      const line = budget?.lines.find((l) => l.categoryId === c.id);
      const budgeted = line?.amount ?? ZERO;
      const actual = spent.get(c.id) ?? ZERO;
      const pending = waiting.find((w) => w.categoryId === c.id)?._sum.amount ?? ZERO;
      return { categoryId: c.id, name: c.name, nameTa: c.nameTa, isActive: c.isActive, note: line?.note ?? null, lastYear: before.get(c.id) ?? ZERO, budgeted, actual, pending, remaining: budgeted.minus(actual) };
    })
    .filter((l) => l.isActive || !l.budgeted.isZero() || !l.actual.isZero());
  return {
    year: { label: year.label, startDate: fromDate(year.startDate), endDate: fromDate(year.endDate) },
    budget: budget ? { id: budget.id, status: budget.status, updatedBy: budget.updatedBy, approvedAt: budget.approvedAt, remarks: budget.remarks, resolutionNumber: budget.resolutionNumber, resolutionDate: fromDate(budget.resolutionDate) } : null,
    lines,
    totals: Object.fromEntries(['lastYear', 'budgeted', 'actual', 'pending', 'remaining'].map((k) => [k, sum(lines.map((l) => l[k]))])),
  };
}

/** The approved figure for one category, so an approver can see what is left. */
export async function budgetForCategory(temple, date, categoryId) {
  const year = yearFor(temple.fyStartMonth, date);
  const budget = await findBudget(temple.id, year.label);
  const line = budget?.status === 'APPROVED' ? budget.lines.find((l) => l.categoryId === categoryId) : null;
  if (!line) return null;
  const actual = (await actuals(temple.id, year)).get(categoryId) ?? ZERO;
  return { budgeted: line.amount, actual, remaining: line.amount.minus(actual) };
}

/** Saving a budget always returns it to draft: changed figures need a new approval. */
export function saveBudget(req) {
  const { date, lines, remarks = null } = req.body;
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const year = await openYear(tx, req.temple, date);
    const count = await tx.expenseCategory.count({ where: { templeId, id: { in: lines.map((l) => l.categoryId) } } });
    if (count !== lines.length) throw new AppError(400, 'VALIDATION_ERROR', 'Unknown category');
    const before = await findBudget(templeId, year.label, tx);
    const data = { status: 'DRAFT', updatedBy: req.user.id, approvedBy: null, approvedAt: null, remarks, resolutionNumber: null, resolutionDate: null };
    const budget = await tx.budget.upsert({
      where: { financialYearId: year.id },
      create: { templeId, financialYearId: year.id, ...data },
      update: data,
    });
    await tx.budgetLine.deleteMany({ where: { budgetId: budget.id } });
    await tx.budgetLine.createMany({ data: lines.map((l) => ({ templeId, budgetId: budget.id, categoryId: l.categoryId, amount: new Decimal(l.amount), note: l.note ?? null })) });
    await record(tx, req, 'budget.save', 'budget', budget.id, before?.lines ?? null, lines);
    return { id: budget.id, status: budget.status };
  });
}

export function approveBudget(req, id) {
  return prisma.$transaction(async (tx) => {
    const budget = await tx.budget.findFirst({ where: { id, templeId: req.temple.id }, include: { lines: true, financialYear: true } });
    if (!budget) throw notFoundError('Budget');
    if (budget.updatedBy === req.user.id) throw new AppError(403, 'SAME_PERSON', 'You cannot approve a budget you prepared');
    if (!budget.lines.length) throw new AppError(409, 'INVALID_STATE', 'The budget has no figures');
    await openYear(tx, req.temple, fromDate(budget.financialYear.startDate));
    const resolution = { resolutionNumber: req.body.resolutionNumber ?? null, resolutionDate: req.body.resolutionDate ?? null };
    const { count } = await tx.budget.updateMany({
      where: { id, status: 'DRAFT', updatedBy: budget.updatedBy },
      data: { status: 'APPROVED', approvedBy: req.user.id, approvedAt: new Date(), ...resolution, resolutionDate: toDate(resolution.resolutionDate) },
    });
    if (count !== 1) throw new AppError(409, 'INVALID_STATE', 'The budget is already approved or has just changed');
    await record(tx, req, 'budget.approve', 'budget', id, { status: 'DRAFT' }, { status: 'APPROVED', ...resolution });
    return { id, status: 'APPROVED' };
  });
}

