import { prisma } from '../config/db.js';

/** Pass a transaction client as `db` so the log commits with the change it records. */
export const audit = (entry, db = prisma) => db.auditLog.create({ data: entry });

export const recentActivity = (actorId, take = 10) =>
  prisma.auditLog.findMany({
    where: { actorId },
    orderBy: { createdAt: 'desc' },
    take,
    select: { id: true, action: true, ipAddress: true, createdAt: true },
  });
