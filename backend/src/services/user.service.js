import bcrypt from 'bcryptjs';
import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { currentAccess, forbidden, isOrgAdminOf, isSuperAdmin } from './access.service.js';
import { audit } from './audit.service.js';
import { BCRYPT_ROUNDS } from './auth.service.js';
import { record } from './temple.service.js';

const select = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  designation: true,
  isActive: true,
  mustChangePassword: true,
  lockedUntil: true,
  lastLoginAt: true,
  organisation: { select: { id: true, name: true } },
  roles: { select: { role: { select: { code: true } } } },
  templeAccess: { select: { validUntil: true, temple: { select: { name: true } }, role: { select: { code: true } } } },
};
const view = ({ roles, templeAccess, lockedUntil, ...u }) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return {
    ...u,
    roles: roles.map((r) => r.role.code),
    locked: Boolean(lockedUntil && lockedUntil > new Date()),
    // Only access that still counts today.
    temples: templeAccess.filter((a) => !a.validUntil || fromDate(a.validUntil) >= today).map((a) => ({ name: a.temple.name, role: a.role.code })),
  };
};

const canAdministerUsers = (actor) => isSuperAdmin(actor) || actor.roles.includes('ORG_ADMIN');

export async function listUsers(actor) {
  if (!canAdministerUsers(actor)) throw forbidden();
  const where = isSuperAdmin(actor) ? {} : { organisationId: actor.organisation?.id ?? null, NOT: { organisationId: null } };
  return (await prisma.user.findMany({ where, select, orderBy: { fullName: 'asc' } })).map(view);
}

export async function createUser(req) {
  const { email, fullName, password, orgAdmin, phone, designation } = req.body;
  if (!canAdministerUsers(req.user)) throw forbidden();
  const organisationId = req.body.organisationId ?? req.user.organisation?.id;
  if (!organisationId) throw new AppError(400, 'VALIDATION_ERROR', 'Choose an organisation', [{ field: 'organisationId', message: 'Required' }]);
  // Only a Super Admin may appoint organisation administrators.
  if (!isOrgAdminOf(req.user, organisationId) || (orgAdmin && !isSuperAdmin(req.user))) throw forbidden();
  if (!(await prisma.organisation.findUnique({ where: { id: organisationId } }))) throw notFoundError('Organisation');
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const role = orgAdmin ? await prisma.role.findUnique({ where: { code: 'ORG_ADMIN' } }) : null;
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { email, fullName, phone, designation, passwordHash, mustChangePassword: true, organisationId, roles: role ? { create: { roleId: role.id } } : undefined },
      select,
    });
    await audit({ actorId: req.user.id, action: 'user.create', entity: 'user', recordId: user.id, after: { email, fullName, orgAdmin }, ipAddress: req.ip }, tx);
    return view(user);
  });
}

/** The account another person may administer. */
async function manageable(actor, id) {
  if (!canAdministerUsers(actor)) throw forbidden();
  const target = await prisma.user.findUnique({ where: { id }, select });
  if (!target || (!isSuperAdmin(actor) && target.organisation?.id !== actor.organisation?.id)) throw notFoundError('User');
  const roles = view(target).roles;
  if (id === actor.id) throw new AppError(403, 'FORBIDDEN', 'You cannot change your own account here');
  if (!isSuperAdmin(actor) && roles.some((r) => r === 'SUPER_ADMIN' || r === 'ORG_ADMIN')) throw forbidden();
  return target;
}

export async function resetUserPassword(req, id) {
  await manageable(req.user, id);
  const passwordHash = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: true, failedLoginCount: 0, lockedUntil: null, tokenVersion: { increment: 1 } } });
    await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit({ actorId: req.user.id, action: 'user.password_reset', entity: 'user', recordId: id, ipAddress: req.ip }, tx);
  });
}

export async function updateUser(req, id) {
  const actor = req.user;
  const target = await manageable(actor, id);
  const { isActive, ...details } = req.body;
  // Switching an account on or off also clears a lock and ends its sessions; editing details does neither.
  const status = isActive === undefined ? {} : { isActive, failedLoginCount: 0, lockedUntil: null, tokenVersion: { increment: 1 } };
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: { ...details, ...status },
      select,
    });
    if (isActive === false) await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit({ actorId: actor.id, action: 'user.update', entity: 'user', recordId: id, before: { isActive: target.isActive, fullName: target.fullName, phone: target.phone, designation: target.designation }, after: req.body, ipAddress: req.ip }, tx);
    return view(user);
  });
}

// ---- access to one temple ----
export async function listTempleUsers(temple) {
  const rows = await prisma.userTempleAccess.findMany({
    where: { templeId: temple.id },
    include: { role: true, user: { select: { id: true, email: true, fullName: true, phone: true, isActive: true, lastLoginAt: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return rows.map((a) => {
    const validUntil = fromDate(a.validUntil);
    return { ...a.user, userId: a.userId, role: a.role.code, validUntil, note: a.note, expired: Boolean(validUntil && validUntil < today) };
  });
}

/** Temple admins manage everyone below them; only organisation admins manage temple admins. */
function assertMayAssign(req, userId, role) {
  if (userId === req.user.id) throw new AppError(403, 'FORBIDDEN', 'You cannot change your own access');
  if (role === 'TEMPLE_ADMIN' && !isOrgAdminOf(req.user, req.temple.organisationId)) throw forbidden();
}

export async function grantAccess(req) {
  const { email, role: code, fullName, password, phone, note } = req.body;
  const validUntil = toDate(req.body.validUntil) ?? null;
  const { organisationId } = req.temple;
  const existing = await prisma.user.findUnique({ where: { email }, include: { roles: { include: { role: true } } } });
  if (existing) {
    // An account from another organisation (or a system account) cannot be attached.
    if (existing.organisationId !== organisationId) throw new AppError(409, 'EMAIL_UNAVAILABLE', 'This email cannot be used for this temple');
    assertMayAssign(req, existing.id, code);
  } else {
    if (!fullName || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No account has this email. Enter a name and a temporary password', [
        { field: 'fullName', message: 'Required for a new account' },
        { field: 'password', message: 'Required for a new account' },
      ]);
    }
    assertMayAssign(req, null, code);
  }
  const role = await prisma.role.findUnique({ where: { code } });
  const passwordHash = existing ? null : await bcrypt.hash(password, BCRYPT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    const user = existing ?? (await tx.user.create({ data: { email, fullName, phone, passwordHash, mustChangePassword: true, organisationId } }));
    const key = { userId: user.id, templeId: req.temple.id, roleId: role.id };
    // Access that has ended is given again on the same record; current access is refused as a duplicate.
    const ended = await tx.userTempleAccess.findFirst({ where: { ...key, NOT: currentAccess() } });
    if (ended) await tx.userTempleAccess.update({ where: { userId_templeId_roleId: key }, data: { validUntil, note: note ?? null } });
    else await tx.userTempleAccess.create({ data: { ...key, validUntil, note } });
    await record(tx, req, 'access.grant', 'user', user.id, null, { email, role: code, validUntil: fromDate(validUntil), note });
    return { userId: user.id, email, fullName: user.fullName, role: code };
  });
}

export async function revokeAccess(req, userId, code) {
  assertMayAssign(req, userId, code);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.userTempleAccess.deleteMany({ where: { userId, templeId: req.temple.id, role: { code } } });
    if (!count) throw notFoundError('Access');
    await record(tx, req, 'access.revoke', 'user', userId, { role: code }, null);
  });
}
