import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';

/** Access that has not passed its last day (India time). */
export const currentAccess = () => ({
  OR: [{ validUntil: null }, { validUntil: { gte: new Date(`${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}T00:00:00Z`) } }],
});

export const isSuperAdmin = (user) => user.roles.includes('SUPER_ADMIN');
export const isOrgAdminOf = (user, organisationId) =>
  isSuperAdmin(user) || (user.roles.includes('ORG_ADMIN') && user.organisation?.id === organisationId);

async function permissionsByRole() {
  const rows = await prisma.rolePermission.findMany({ include: { role: true, permission: true } });
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.role.code)) map.set(r.role.code, []);
    map.get(r.role.code).push(r.permission.code);
  }
  return map;
}

function rolesAt(user, temple, access) {
  const roles = access.filter((a) => a.templeId === temple.id).map((a) => a.role.code);
  if (isSuperAdmin(user)) roles.push('SUPER_ADMIN');
  else if (isOrgAdminOf(user, temple.organisationId)) roles.push('ORG_ADMIN');
  return roles;
}

/** Returns each temple the user may see, with their roles and permissions there. */
export async function withAccess(user, temples) {
  const [map, access] = await Promise.all([
    permissionsByRole(),
    prisma.userTempleAccess.findMany({ where: { userId: user.id, ...currentAccess() }, include: { role: true } }),
  ]);
  return temples.flatMap((temple) => {
    const roles = rolesAt(user, temple, access);
    const permissions = [...new Set(roles.flatMap((r) => map.get(r) ?? []))];
    return permissions.includes('temple:read') ? [{ ...temple, roles, permissions }] : [];
  });
}

export const forbidden = () => new AppError(403, 'FORBIDDEN', 'You do not have permission to do this');
