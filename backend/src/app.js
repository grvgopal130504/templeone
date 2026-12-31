import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { apiLimiter, corsAllowlist } from './middleware/security.js';
import { errorHandler, notFound } from './middleware/error.js';
import { apiRoutes } from './routes/index.js';

/** Security headers. With the frontend served from here, the page's own inline script, photos and PDF previews are allowed. */
function securityHeaders(index) {
  if (!index) return helmet();
  const hashes = [...readFileSync(index, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(([, code]) => `'sha256-${createHash('sha256').update(code.replace(/\r\n/g, '\n')).digest('base64')}'`);
  return helmet({ contentSecurityPolicy: { directives: { 'script-src': ["'self'", ...hashes], 'img-src': ["'self'", 'data:', 'blob:'], 'frame-src': ["'self'", 'blob:'] } } });
}

export function createApp() {
  const web = env.WEB_DIR && path.resolve(env.WEB_DIR);
  const index = web && path.join(web, 'index.html');
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  // One line per request. The query string is left out: it can hold names and search terms.
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () =>
      logger.info('request', { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Date.now() - started, user: req.user?.id }));
    next();
  });
  app.use(securityHeaders(index), corsAllowlist, express.json({ limit: '100kb' }), cookieParser());
  // Opening the bare backend address in a browser shows that it is up. /api/v1/health also checks the database.
  if (!web) app.get('/', (_req, res) => res.type('text/plain').send('Welcome to the NEXORA Temple API. The backend is running.'));
  app.use('/api/v1', apiLimiter(), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, apiRoutes());
  if (web) {
    app.use(express.static(web, { index: false }));
    // Every other page address is the app itself, so a refresh or a shared link works.
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || path.extname(req.path)) return next();
      res.set('Cache-Control', 'no-cache');
      return res.sendFile(index);
    });
  }
  app.use(notFound, errorHandler);
  return app;
}
