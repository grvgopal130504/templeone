import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, snapshot, toDate } from '../utils/data.js';
import { forbidden, isOrgAdminOf, isSuperAdmin, withAccess } from './access.service.js';
import { audit } from './audit.service.js';

// ---- organisations ----
export const listOrganisations = (user) =>
  prisma.organisation.findMany({
    where: isSuperAdmin(user) ? {} : { id: user.organisation?.id ?? '00000000-0000-0000-0000-000000000000' },
    orderBy: { name: 'asc' },
  });

export function saveOrganisation(req, id) {
  if (!isSuperAdmin(req.user)) throw forbidden();
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.organisation.findUnique({ where: { id } }) : null;
    if (id && !before) throw notFoundError('Organisation');
    const after = id
      ? await tx.organisation.update({ where: { id }, data: req.body })
      : await tx.organisation.create({ data: req.body });
    await audit(
      { actorId: req.user.id, action: id ? 'organisation.update' : 'organisation.create', entity: 'organisation', recordId: after.id, before: snapshot(before), after: snapshot(after), ipAddress: req.ip },
      tx,
    );
    return after;
  });
}

// ---- temples ----
export const listTemples = async (user) =>
  withAccess(user, await prisma.temple.findMany({ orderBy: { name: 'asc' }, include: { organisation: { select: { name: true } } } }));

/** Records a change in the same transaction, scoped to the temple. */
export const record = (tx, req, action, entity, recordId, before, after, templeId = req.temple.id) =>
  audit({ actorId: req.user.id, action, templeId, entity, recordId, before: snapshot(before), after: snapshot(after), ipAddress: req.ip }, tx);

export async function createTemple(req) {
  const organisationId = req.body.organisationId ?? req.user.organisation?.id;
  if (!organisationId) throw new AppError(400, 'VALIDATION_ERROR', 'Choose an organisation', [{ field: 'organisationId', message: 'Required' }]);
  if (!isOrgAdminOf(req.user, organisationId)) throw forbidden();
  if (!(await prisma.organisation.findUnique({ where: { id: organisationId } }))) throw notFoundError('Organisation');
  return prisma.$transaction(async (tx) => {
    const temple = await tx.temple.create({ data: { ...req.body, organisationId } });
    await record(tx, req, 'temple.create', 'temple', temple.id, null, temple, temple.id);
    return temple;
  });
}

export function updateTemple(req) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.temple.findUnique({ where: { id: req.temple.id } });
    // Changing it later would make existing financial years overlap.
    const { fyStartMonth } = req.body;
    if (fyStartMonth && fyStartMonth !== before.fyStartMonth && (await tx.financialYear.count({ where: { templeId: before.id } }))) {
      throw new AppError(409, 'INVALID_STATE', 'The financial year cannot change after money has been recorded');
    }
    const after = await tx.temple.update({ where: { id: req.temple.id }, data: req.body });
    await record(tx, req, 'temple.update', 'temple', after.id, before, after);
    return after;
  });
}

// ---- bank accounts ----
export const maskAccount = (number) => `${'•'.repeat(Math.max(number.length - 4, 0))}${number.slice(-4)}`;
const masked = (row) => row && { ...row, accountNumber: maskAccount(row.accountNumber) };

export async function listBankAccounts(temple) {
  const rows = await prisma.templeBankAccount.findMany({ where: { templeId: temple.id }, orderBy: { createdAt: 'asc' } });
  return temple.permissions.includes('bank:manage') ? rows : rows.map(masked);
}

export function saveBankAccount(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.templeBankAccount.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Bank account');
    const after = id
      ? await tx.templeBankAccount.update({ where: { id }, data: req.body })
      : await tx.templeBankAccount.create({ data: { ...req.body, templeId } });
    // Full account numbers are kept out of the audit log.
    await record(tx, req, id ? 'bank.update' : 'bank.create', 'bank_account', after.id, masked(before), masked(after));
    return after;
  });
}

// ---- committees ----
const seatView = (s) => ({ ...s, startDate: fromDate(s.startDate), endDate: fromDate(s.endDate) });

export async function listCommittees(temple) {
  const rows = await prisma.committee.findMany({
    where: { templeId: temple.id },
    orderBy: [{ kind: 'desc' }, { name: 'asc' }],
    include: { members: { orderBy: { createdAt: 'asc' }, include: { member: { select: { name: true, memberCode: true, phone: true } } } } },
  });
  return rows.map((c) => ({ ...c, members: c.members.map(seatView) }));
}

export function saveCommittee(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.committee.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Committee');
    const after = id
      ? await tx.committee.update({ where: { id }, data: req.body })
      : await tx.committee.create({ data: { ...req.body, templeId } });
    await record(tx, req, id ? 'committee.update' : 'committee.create', 'committee', after.id, before, after);
    return after;
  });
}

export function saveSeat(req, committeeId, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    if (!(await tx.committee.findFirst({ where: { id: committeeId, templeId } }))) throw notFoundError('Committee');
    const before = id ? await tx.committeeMember.findFirst({ where: { id, committeeId, templeId } }) : null;
    if (id && !before) throw notFoundError('Committee member');
    if (!id && !(await tx.member.findFirst({ where: { id: req.body.memberId, templeId } }))) throw notFoundError('Member');
    const { startDate, endDate, ...rest } = req.body;
    const data = { ...rest, startDate: toDate(startDate), endDate: toDate(endDate) };
    const start = data.startDate === undefined ? before?.startDate : data.startDate;
    const end = data.endDate === undefined ? before?.endDate : data.endDate;
    if (start && end && end < start) throw new AppError(400, 'VALIDATION_ERROR', 'End date is before start date', [{ field: 'endDate', message: 'End date is before start date' }]);
    const after = id
      ? await tx.committeeMember.update({ where: { id }, data })
      : await tx.committeeMember.create({ data: { ...data, committeeId, templeId } });
    await record(tx, req, id ? 'committee_member.update' : 'committee_member.create', 'committee_member', after.id, before, after);
    return seatView(after);
  });
}

export function removeSeat(req, committeeId, id) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.committeeMember.findFirst({ where: { id, committeeId, templeId: req.temple.id } });
    if (!before) throw notFoundError('Committee member');
    await tx.committeeMember.delete({ where: { id } });
    await record(tx, req, 'committee_member.delete', 'committee_member', id, before, null);
  });
}
