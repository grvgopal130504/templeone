import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends in _test (it gets wiped).');
}

export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      JWT_ACCESS_SECRET: 'test-only-secret-test-only-secret-123456',
      CORS_ORIGINS: 'http://localhost:5173',
      AUTH_RATE_LIMIT: '1000',
      API_RATE_LIMIT: '100000',
      FORCE_PASSWORD_CHANGE: 'false',
      UPLOAD_DIR: 'node_modules/.test-uploads',
    },
    globalSetup: './tests/global-setup.js',
    fileParallelism: false,
  },
});
