import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Runs against the development database. Start it and run "npm run db:setup" first.
if (existsSync('backend/.env')) process.loadEnvFile('backend/.env');

const web = `http://localhost:${process.env.WEB_PORT || 5173}`;

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { baseURL: web, launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined } },
  webServer: { command: 'npm run dev', url: `${web}/api/v1/health`, reuseExistingServer: true, timeout: 60_000 },
});
