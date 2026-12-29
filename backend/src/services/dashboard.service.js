import { prisma } from '../config/db.js';
import { recentActivity } from './audit.service.js';
import { listTemples } from './temple.service.js';

async function memberCounts(user) {
  const ids = (await listTemples(user)).filter((t) => t.permissions.includes('member:read')).map((t) => t.id);
  if (!ids.length) return null;
  const where = { templeId: { in: ids } };
  const [total, active] = await Promise.all([
    prisma.member.count({ where }),
    prisma.member.count({ where: { ...where, status: 'ACTIVE' } }),
  ]);
  return { total, active, temples: ids.length };
}

export async function summary(user) {
  const isSuperAdmin = user.roles.includes('SUPER_ADMIN');
  const [activity, activeUsers, activeSessions] = await Promise.all([
    recentActivity(user.id),
    isSuperAdmin ? prisma.user.count({ where: { isActive: true } }) : null,
    isSuperAdmin ? prisma.refreshToken.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }) : null,
  ]);
  return { activity, members: await memberCounts(user), system: isSuperAdmin ? { activeUsers, activeSessions } : null };
}
