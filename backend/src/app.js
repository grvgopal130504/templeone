import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { apiLimiter, corsAllowlist } from './middleware/security.js';
import { errorHandler, notFound } from './middleware/error.js';
import { apiRoutes } from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  // One line per request. The query string is left out: it can hold names and search terms.
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () =>
      logger.info('request', { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, ms: Date.now() - started, user: req.user?.id }));
    next();
  });
  app.use(helmet(), corsAllowlist, express.json({ limit: '100kb' }), cookieParser());
  // Opening the bare backend address in a browser shows that it is up. /api/v1/health also checks the database.
  app.get('/', (_req, res) => res.type('text/plain').send('Welcome to the NEXORA Temple API. The backend is running.'));
  app.use('/api/v1', apiLimiter(), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, apiRoutes());
  app.use(notFound, errorHandler);
  return app;
}
