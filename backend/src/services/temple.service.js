import { prisma } from '../config/db.js';
import { bankLedger } from './posting.service.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, snapshot, toDate } from '../utils/data.js';
import { forbidden, isOrgAdminOf, isSuperAdmin, withAccess } from './access.service.js';
import { audit } from './audit.service.js';

// ---- organisations ----
const organisationView = ({ _count, ...o }) => ({ ...o, registrationDate: fromDate(o.registrationDate), templeCount: _count?.temples });

export const listOrganisations = async (user) =>
  (await prisma.organisation.findMany({
    where: isSuperAdmin(user) ? {} : { id: user.organisation?.id ?? '00000000-0000-0000-0000-000000000000' },
    orderBy: { name: 'asc' },
    include: { _count: { select: { temples: true } } },
  })).map(organisationView);

export function saveOrganisation(req, id) {
  if (!isSuperAdmin(req.user)) throw forbidden();
  const data = { ...req.body, registrationDate: toDate(req.body.registrationDate) };
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.organisation.findUnique({ where: { id } }) : null;
    if (id && !before) throw notFoundError('Organisation');
    const after = id
      ? await tx.organisation.update({ where: { id }, data })
      : await tx.organisation.create({ data });
    await audit(
      { actorId: req.user.id, action: id ? 'organisation.update' : 'organisation.create', entity: 'organisation', recordId: after.id, before: snapshot(before), after: snapshot(after), ipAddress: req.ip },
      tx,
    );
    return organisationView(after);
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
const bankView = (row) => ({ ...row, openedOn: fromDate(row.openedOn) });
const masked = (row) => row && { ...row, accountNumber: maskAccount(row.accountNumber) };

export async function listBankAccounts(temple) {
  const rows = await prisma.templeBankAccount.findMany({ where: { templeId: temple.id }, orderBy: { createdAt: 'asc' } });
  const views = rows.map(bankView);
  return temple.permissions.includes('bank:manage') ? views : views.map(masked);
}

export function saveBankAccount(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.templeBankAccount.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Bank account');
    const data = { ...req.body, openedOn: toDate(req.body.openedOn) };
    const after = id
      ? await tx.templeBankAccount.update({ where: { id }, data })
      : await tx.templeBankAccount.create({ data: { ...data, templeId } });
    if (after.isActive) await bankLedger(tx, templeId, after.id, after.isChit ? 'CHIT' : 'TEMPLE');
    // Full account numbers are kept out of the audit log.
    await record(tx, req, id ? 'bank.update' : 'bank.create', 'bank_account', after.id, masked(before), masked(after));
    return bankView(after);
  });
}

// ---- committees ----
const seatView = (s) => ({ ...s, startDate: fromDate(s.startDate), endDate: fromDate(s.endDate) });

const committeeView = (c) => ({ ...c, formedOn: fromDate(c.formedOn), termEndsOn: fromDate(c.termEndsOn) });

export async function listCommittees(temple) {
  const rows = await prisma.committee.findMany({
    where: { templeId: temple.id },
    orderBy: [{ kind: 'desc' }, { name: 'asc' }],
    include: { members: { orderBy: { createdAt: 'asc' }, include: { member: { select: { name: true, memberCode: true, phone: true } } } } },
  });
  return rows.map((c) => ({ ...committeeView(c), members: c.members.map(seatView) }));
}

export function saveCommittee(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.committee.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Committee');
    const data = { ...req.body, formedOn: toDate(req.body.formedOn), termEndsOn: toDate(req.body.termEndsOn) };
    const formed = data.formedOn ?? before?.formedOn;
    const ends = data.termEndsOn === undefined ? before?.termEndsOn : data.termEndsOn;
    if (formed && ends && ends < formed) throw new AppError(400, 'VALIDATION_ERROR', 'The term ends before it starts', [{ field: 'termEndsOn', message: 'Before the formation date' }]);
    const after = id
      ? await tx.committee.update({ where: { id }, data })
      : await tx.committee.create({ data: { ...data, templeId } });
    await record(tx, req, id ? 'committee.update' : 'committee.create', 'committee', after.id, before, after);
    return committeeView(after);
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
