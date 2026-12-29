import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { corsAllowlist } from './middleware/security.js';
import { errorHandler, notFound } from './middleware/error.js';
import { apiRoutes } from './routes/index.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet(), corsAllowlist, express.json({ limit: '100kb' }), cookieParser());
  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, apiRoutes());
  app.use(notFound, errorHandler);
  return app;
}
