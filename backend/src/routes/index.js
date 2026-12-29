import { Router } from 'express';
import { prisma } from '../config/db.js';
import { getSummary } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middleware/auth.js';
import { ok } from '../utils/http.js';
import { authRoutes } from './auth.routes.js';
import { organisationRoutes, templeRoutes, userRoutes } from './temple.routes.js';

export function apiRoutes() {
  const router = Router();
  router.get('/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    ok(res, { status: 'ok' });
  });
  router.use('/auth', authRoutes());
  router.get('/dashboard/summary', authenticate, getSummary);
  router.use('/organisations', authenticate, organisationRoutes());
  router.use('/temples', authenticate, templeRoutes());
  router.use('/users', authenticate, userRoutes());
  return router;
}
