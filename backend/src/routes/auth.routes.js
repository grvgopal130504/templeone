import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter, checkOrigin } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, forgotSchema, loginSchema, resetSchema } from '../validators/auth.validator.js';

export function authRoutes() {
  const router = Router();
  const limit = authLimiter();
  router.post('/login', limit, checkOrigin, validate(loginSchema), c.login);
  router.post('/forgot-password', limit, validate(forgotSchema), c.forgotPassword);
  router.post('/reset-password', limit, validate(resetSchema), c.resetPassword);
  router.post('/refresh', checkOrigin, c.refresh);
  router.post('/logout', checkOrigin, c.logout);
  router.post('/change-password', limit, checkOrigin, authenticate, validate(changePasswordSchema), c.changePassword);
  router.get('/me', authenticate, c.me);
  return router;
}
