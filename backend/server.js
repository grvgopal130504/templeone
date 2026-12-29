import { createApp } from './src/app.js';
import { env } from './src/config/env.js';
import { prisma } from './src/config/db.js';
import { logger } from './src/utils/logger.js';
import { closePdfBrowser } from './src/services/pdf.service.js';

const server = createApp().listen(env.PORT, () => logger.info(`API listening on port ${env.PORT}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => closePdfBrowser().catch(() => {}).then(() => prisma.$disconnect()).finally(() => process.exit(0))));
}
