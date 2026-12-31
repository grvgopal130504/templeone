import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { sum, today, ZERO } from '../utils/money.js';
import { issueReceipt, ownOnly } from './receipt.service.js';
import { record } from './temple.service.js';
import { currentAccess } from './access.service.js';

/** Number of payments that have fallen due between start and `asOf`. */
export function periodsDue({ kind, startDate, endDate }, asOf) {
  const end = endDate && endDate < asOf ? endDate : asOf;
  if (end < startDate) return 0;
  if (kind === 'FESTIVAL') return 1;
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  if (kind === 'MONTHLY') return (ey - sy) * 12 + (em - sm) + 1;
  return ey - sy + (em > sm || (em === sm && ed >= sd) ? 1 : 0);
}

async function withDues(templeId, rows) {
  const members = await prisma.member.findMany({ where: { id: { in: rows.map((r) => r.memberId).filter(Boolean) }, templeId }, select: { id: true, name: true, memberCode: true, phone: true } });
  const families = await prisma.family.findMany({ where: { id: { in: rows.map((r) => r.familyId).filter(Boolean) }, templeId }, select: { id: true, name: true, familyCode: true, phone: true } });
  const collectors = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.collectorId).filter(Boolean) } }, select: { id: true, fullName: true } });
  const paid = await prisma.sandhaCollection.findMany({
    where: { templeId, subscriptionId: { in: rows.map((r) => r.id) }, receipt: { status: 'ISSUED' } },
    select: { subscriptionId: true, receipt: { select: { amount: true } } },
  });
  return rows.map((r) => {
    const view = { ...r, startDate: fromDate(r.startDate), endDate: fromDate(r.endDate) };
    const payer = r.memberId ? members.find((m) => m.id === r.memberId) : families.find((f) => f.id === r.familyId);
    const totalPaid = sum(paid.filter((p) => p.subscriptionId === r.id).map((p) => p.receipt.amount));
    const due = r.amount.times(periodsDue(view, today())).minus(totalPaid);
    return { ...view, payerName: payer?.name, payerCode: payer?.memberCode ?? payer?.familyCode, payerPhone: payer?.phone ?? null, collectorName: collectors.find((c) => c.id === r.collectorId)?.fullName ?? null, paid: totalPaid, due: due.isNegative() ? ZERO : due, advance: due.isNegative() ? due.negated() : ZERO };
  });
}

export async function listSubscriptions(req, { pendingOnly, memberId }) {
  const rows = await prisma.subscription.findMany({ where: { templeId: req.temple.id, memberId }, orderBy: { createdAt: 'asc' } });
  const all = await withDues(req.temple.id, rows);
  return pendingOnly ? all.filter((s) => !s.due.isZero()) : all;
}

/** People who can be asked to follow up on a plan: active users whose role at this temple can collect money. */
export async function listPlanCollectors(templeId) {
  const users = await prisma.user.findMany({
    where: { isActive: true, templeAccess: { some: { templeId, ...currentAccess(), role: { permissions: { some: { permission: { code: 'collection:create' } } } } } } },
    select: { id: true, fullName: true },
    orderBy: { fullName: 'asc' },
  });
  return users;
}

async function assertCollector(templeId, collectorId) {
  if (collectorId && !(await listPlanCollectors(templeId)).some((u) => u.id === collectorId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Choose a user of this temple', [{ field: 'collectorId', message: 'Not a user of this temple' }]);
  }
}

export async function createSubscription(req) {
  const { memberId, familyId, startDate, endDate, ...rest } = req.body;
  const templeId = req.temple.id;
  await assertCollector(templeId, req.body.collectorId);
  return prisma.$transaction(async (tx) => {
    const payer = memberId ? await tx.member.findFirst({ where: { id: memberId, templeId } }) : await tx.family.findFirst({ where: { id: familyId, templeId } });
    if (!payer) throw notFoundError(memberId ? 'Member' : 'Family');
    const row = await tx.subscription.create({
      data: { ...rest, memberId, familyId, templeId, startDate: toDate(startDate), endDate: toDate(endDate), createdBy: req.user.id },
    });
    await record(tx, req, 'subscription.create', 'subscription', row.id, null, row);
    return row;
  });
}

/** Amount and start date are fixed, so past dues never change. End a plan and start another. */
export async function updateSubscription(req, id) {
  await assertCollector(req.temple.id, req.body.collectorId);
  return prisma.$transaction(async (tx) => {
    const before = await tx.subscription.findFirst({ where: { id, templeId: req.temple.id } });
    if (!before) throw notFoundError('Subscription');
    const { name, isActive, endDate, collectorId, collectionDay, remarks } = req.body;
    let end = endDate === undefined ? undefined : toDate(endDate);
    // Stopping ends the dues today, even if a later end date had been planned.
    if (isActive === false && !end && (!before.endDate || before.endDate > toDate(today()))) end = toDate(today());
    if (isActive === true && endDate === undefined && before.endDate) {
      // Resuming must not bill the months the plan was stopped.
      const view = { kind: before.kind, startDate: fromDate(before.startDate), endDate: fromDate(before.endDate) };
      if (periodsDue(view, today()) < periodsDue({ ...view, endDate: null }, today())) {
        throw new AppError(409, 'CONFLICT', 'Instalments were missed while this plan was stopped. Add a new plan instead');
      }
      end = null;
    }
    if (end && end < before.startDate) throw new AppError(400, 'VALIDATION_ERROR', 'End date is before start date', [{ field: 'endDate', message: 'End date is before start date' }]);
    const after = await tx.subscription.update({ where: { id }, data: { name, isActive, endDate: end, collectorId, collectionDay, remarks } });
    await record(tx, req, 'subscription.update', 'subscription', id, before, after);
    return after;
  });
}

export async function collectSandha(req) {
  const templeId = req.temple.id;
  const { subscriptionId } = req.body;
  let { kind, memberId, familyId, payerName } = req.body;
  if (subscriptionId) {
    const plan = await prisma.subscription.findFirst({ where: { id: subscriptionId, templeId } });
    if (!plan) throw notFoundError('Subscription');
    ({ kind, memberId, familyId } = plan);
    payerName = undefined;
  }
  if (memberId) {
    const member = await prisma.member.findFirst({ where: { id: memberId, templeId } });
    if (!member) throw notFoundError('Member');
    payerName = member.name;
  } else if (familyId) {
    const family = await prisma.family.findFirst({ where: { id: familyId, templeId } });
    if (!family) throw notFoundError('Family');
    payerName = family.name;
  }
  if (!payerName) throw new AppError(400, 'VALIDATION_ERROR', 'Who is paying?', [{ field: 'payerName', message: 'Required' }]);

  return issueReceipt(req, {
    series: 'SDH',
    category: kind,
    payerName,
    memberId,
    incomeKey: kind === 'FESTIVAL' ? 'FESTIVAL_INCOME' : 'SANDHA_INCOME',
    link: (tx, receiptId) => tx.sandhaCollection.create({ data: { templeId, receiptId, subscriptionId, memberId, familyId, kind } }),
  });
}

/** What each collector took in, by payment method: the basis for cash handover. */
export async function collectorSummary(req, { from, to }) {
  const rows = await prisma.receipt.groupBy({
    by: ['collectedBy', 'method'],
    where: { templeId: req.temple.id, status: 'ISSUED', ...ownOnly(req), date: { gte: toDate(from), lte: toDate(to) } },
    _sum: { amount: true },
    _count: true,
  });
  const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.collectedBy) } }, select: { id: true, fullName: true } });
  return rows.map((r) => ({ id: `${r.collectedBy}-${r.method}`, collector: users.find((u) => u.id === r.collectedBy)?.fullName, method: r.method, count: r._count, amount: r._sum.amount }));
}
