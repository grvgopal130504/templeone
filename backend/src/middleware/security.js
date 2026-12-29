import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';

export const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim());

export const corsAllowlist = cors({ origin: allowedOrigins, credentials: true });

/** Blocks cross-site POSTs to cookie-using endpoints (in addition to SameSite=Strict). */
export function checkOrigin(req, _res, next) {
  const origin = req.get('origin');
  if (origin && !allowedOrigins.includes(origin)) throw new AppError(403, 'BAD_ORIGIN', 'Request origin is not allowed');
  next();
}

export const apiLimiter = () =>
  rateLimit({
    windowMs: 60_000,
    limit: env.API_RATE_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly')),
  });

export const authLimiter = () =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit: env.AUTH_RATE_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again later')),
  });
