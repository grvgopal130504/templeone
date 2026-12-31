import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'src/models/schema.prisma',
  migrations: { path: 'migrations' },
  // Migrations need a direct connection; a pooled one (Neon "-pooler") cannot hold their lock.
  datasource: { url: process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://localhost:5432/nexora' },
});
