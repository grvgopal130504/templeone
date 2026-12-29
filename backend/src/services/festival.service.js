import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, sum, ZERO } from '../utils/money.js';
import { listCategories } from './expense.service.js';
import { record } from './temple.service.js';

const fail = (message, code = 'INVALID_STATE') => new AppError(409, code, message);
const dates = (f) => ({ ...f, startDate: fromDate(f.startDate), endDate: fromDate(f.endDate) });
const eventView = (e) => ({ ...e, date: fromDate(e.date) });

/** Income and spending of each festival, from receipts and approved expenses. */
export async function totals(templeId, ids) {
  const where = { templeId, festivalId: { in: ids } };
  const [income, spent, unpaid] = await Promise.all([
    prisma.receipt.groupBy({ by: ['festivalId'], where: { ...where, status: 'ISSUED' }, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ['festivalId'], where: { ...where, status: { in: ['APPROVED', 'PAID'] } }, _sum: { amount: true } }),
    prisma.expense.groupBy({ by: ['festivalId'], where: { ...where, status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] } }, _count: true }),
  ]);
  const of = (rows, id) => rows.find((r) => r.festivalId === id);
  return new Map(ids.map((id) => {
    const i = of(income, id)?._sum.amount ?? ZERO;
    const e = of(spent, id)?._sum.amount ?? ZERO;
    return [id, { income: i, expense: e, balance: i.minus(e), pending: of(unpaid, id)?._count ?? 0 }];
  }));
}

export async function listFestivals(templeId) {
  const rows = await prisma.festival.findMany({ where: { templeId }, orderBy: { startDate: 'desc' } });
  const t = await totals(templeId, rows.map((r) => r.id));
  return rows.map((r) => ({ ...dates(r), ...t.get(r.id) }));
}

async function find(req, id, db = prisma) {
  const festival = await db.festival.findFirst({ where: { id, templeId: req.temple.id } });
  if (!festival) throw notFoundError('Festival');
  return festival;
}

/** A settled or cancelled festival is read-only. */
async function open(tx, req, id) {
  await tx.$queryRaw`SELECT 1 FROM festivals WHERE id = ${id}::uuid AND temple_id = ${req.temple.id}::uuid FOR UPDATE`;
  const festival = await find(req, id, tx);
  if (festival.status !== 'PLANNED') throw fail('This festival is settled or cancelled', 'FESTIVAL_CLOSED');
  return festival;
}

export async function getFestival(req, id) {
  const festival = await find(req, id);
  const templeId = req.temple.id;
  const where = { templeId, festivalId: id };
  const [budget, sponsors, volunteers, events, receipts, expenses, categories, t] = await Promise.all([
    prisma.festivalBudgetLine.findMany({ where }),
    prisma.sponsor.findMany({ where, orderBy: { name: 'asc' } }),
    prisma.volunteer.findMany({ where, orderBy: { name: 'asc' } }),
    prisma.templeEvent.findMany({ where, orderBy: [{ date: 'asc' }, { startTime: 'asc' }] }),
    prisma.receipt.findMany({
      where: { ...where, status: 'ISSUED' },
      select: { id: true, receiptNo: true, payerName: true, amount: true, date: true, sponsorId: true },
      orderBy: { date: 'asc' },
    }),
    prisma.expense.findMany({ where: { ...where, status: { notIn: ['CANCELLED'] } }, select: { id: true, refNo: true, payeeName: true, amount: true, status: true, categoryId: true } }),
    listCategories(templeId),
    totals(templeId, [id]),
  ]);
  const counted = expenses.filter((e) => ['APPROVED', 'PAID'].includes(e.status));
  return {
    ...dates(festival),
    ...t.get(id),
    budget: categories
      .map((c) => ({
        categoryId: c.id, name: c.name, nameTa: c.nameTa, isActive: c.isActive,
        budgeted: budget.find((b) => b.categoryId === c.id)?.amount ?? ZERO,
        actual: sum(counted.filter((e) => e.categoryId === c.id).map((e) => e.amount)),
      }))
      .filter((l) => l.isActive || !l.budgeted.isZero() || !l.actual.isZero()),
    sponsors: sponsors.map((s) => ({ ...s, received: sum(receipts.filter((r) => r.sponsorId === s.id).map((r) => r.amount)) })),
    volunteers,
    events: events.map(eventView),
    receipts: receipts.map((r) => ({ ...r, date: fromDate(r.date) })),
    expenses,
  };
}

export function saveFestival(req, id) {
  const { startDate, endDate, ...rest } = req.body;
  const data = { ...rest, startDate: toDate(startDate), endDate: toDate(endDate) };
  return prisma.$transaction(async (tx) => {
    const before = id ? await open(tx, req, id) : null;
    const after = id ? await tx.festival.update({ where: { id }, data }) : await tx.festival.create({ data: { ...data, templeId: req.temple.id } });
    await record(tx, req, `festival.${id ? 'update' : 'create'}`, 'festival', after.id, before, after);
    return dates(after);
  });
}

export function saveBudget(req, id) {
  const { lines } = req.body;
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    await open(tx, req, id);
    const known = await tx.expenseCategory.count({ where: { templeId, id: { in: lines.map((l) => l.categoryId) } } });
    if (known !== lines.length) throw new AppError(400, 'VALIDATION_ERROR', 'Unknown or repeated category');
    await tx.festivalBudgetLine.deleteMany({ where: { festivalId: id } });
    await tx.festivalBudgetLine.createMany({ data: lines.map((l) => ({ templeId, festivalId: id, categoryId: l.categoryId, amount: new Decimal(l.amount) })) });
    await record(tx, req, 'festival.budget', 'festival', id, null, lines);
  });
}

/** Sponsors and volunteers: add or remove while the festival is open. */
export function addPerson(req, id, model) {
  return prisma.$transaction(async (tx) => {
    await open(tx, req, id);
    const row = await tx[model].create({ data: { ...req.body, templeId: req.temple.id, festivalId: id } });
    await record(tx, req, `${model}.create`, model, row.id, null, row);
    return row;
  });
}

export function removePerson(req, id, model) {
  return prisma.$transaction(async (tx) => {
    const row = await tx[model].findFirst({ where: { id, templeId: req.temple.id } });
    if (!row) throw notFoundError('Record');
    await open(tx, req, row.festivalId);
    if (model === 'sponsor' && (await tx.receipt.count({ where: { sponsorId: id } }))) throw fail('This sponsor has receipts');
    await tx[model].delete({ where: { id } });
    await record(tx, req, `${model}.delete`, model, id, row, null);
  });
}

export function saveEvent(req, id) {
  const templeId = req.temple.id;
  const { date, ...rest } = req.body;
  return prisma.$transaction(async (tx) => {
    if (rest.festivalId) await find(req, rest.festivalId, tx);
    const before = id ? await tx.templeEvent.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Event');
    const data = { ...rest, festivalId: rest.festivalId ?? null, date: toDate(date) };
    const after = id ? await tx.templeEvent.update({ where: { id }, data }) : await tx.templeEvent.create({ data: { ...data, templeId } });
    await record(tx, req, `event.${id ? 'update' : 'create'}`, 'event', after.id, before, after);
    return eventView(after);
  });
}

export function removeEvent(req, id) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.templeEvent.findFirst({ where: { id, templeId: req.temple.id } });
    if (!row) throw notFoundError('Event');
    await tx.templeEvent.delete({ where: { id } });
    await record(tx, req, 'event.delete', 'event', id, row, null);
  });
}

/** Events and festivals that touch one month. */
export async function calendar(templeId, month) {
  const first = toDate(`${month}-01`);
  const next = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
  const [events, festivals] = await Promise.all([
    prisma.templeEvent.findMany({ where: { templeId, date: { gte: first, lt: next } }, orderBy: [{ date: 'asc' }, { startTime: 'asc' }] }),
    prisma.festival.findMany({ where: { templeId, status: { not: 'CANCELLED' }, startDate: { lt: next }, endDate: { gte: first } }, orderBy: { startDate: 'asc' } }),
  ]);
  return { events: events.map(eventView), festivals: festivals.map(dates) };
}

/** Closes the festival's accounts once nothing is waiting. */
export function settle(req, id) {
  return prisma.$transaction(async (tx) => {
    await open(tx, req, id);
    const waiting = await tx.expense.count({ where: { festivalId: id, status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] } } });
    if (waiting) throw fail('Some expenses are not yet paid or cancelled', 'EXPENSES_PENDING');
    await tx.festival.update({ where: { id }, data: { status: 'SETTLED', settledBy: req.user.id, settledAt: new Date() } });
    await record(tx, req, 'festival.settle', 'festival', id, { status: 'PLANNED' }, { status: 'SETTLED' });
  });
}

export function setStatus(req, id, from, to, action) {
  return prisma.$transaction(async (tx) => {
    await find(req, id, tx);
    if (to === 'CANCELLED' && (await tx.receipt.count({ where: { festivalId: id, status: 'ISSUED' } }) || await tx.expense.count({ where: { festivalId: id, status: { not: 'CANCELLED' } } }))) {
      throw fail('Money is recorded against this festival');
    }
    const { count } = await tx.festival.updateMany({ where: { id, status: from }, data: { status: to, settledBy: null, settledAt: null } });
    if (!count) throw fail('This step is not allowed now');
    await record(tx, req, `festival.${action}`, 'festival', id, { status: from }, { status: to, reason: req.body?.reason });
  });
}
