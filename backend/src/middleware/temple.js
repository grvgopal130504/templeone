import { z } from 'zod';
import { prisma } from '../config/db.js';
import { withAccess, forbidden } from '../services/access.service.js';
import { AppError } from '../utils/http.js';

/**
 * Tenant gate for /temples/:templeId/*. A temple the user has no access to
 * answers 404, the same as one that does not exist.
 */
export async function loadTemple(req, _res, next) {
  const id = z.uuid().safeParse(req.params.templeId);
  const temple = id.success ? await prisma.temple.findUnique({ where: { id: id.data } }) : null;
  const [allowed] = temple ? await withAccess(req.user, [temple]) : [];
  if (!allowed) throw new AppError(404, 'NOT_FOUND', 'Temple not found');
  req.temple = allowed;
  next();
}

export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.temple.permissions.includes(permission)) throw forbidden();
  // A deactivated temple is read-only, apart from reactivating it and managing access.
  if (!req.temple.isActive && req.method !== 'GET' && !['temple:update', 'user:manage'].includes(permission)) {
    throw new AppError(409, 'TEMPLE_INACTIVE', 'This temple is deactivated. Activate it to make changes');
  }
  next();
};
