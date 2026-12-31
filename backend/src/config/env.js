import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  APP_URL: z.url().default('http://localhost:5173'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  UPLOAD_DIR: z.string().default('src/uploads'),
  CHROME_PATH: z.string().optional(), // empty means: look in the usual places
  CHROME_NO_SANDBOX: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'), // containers without user namespaces
  WEB_DIR: z.string().optional(), // built frontend to serve from this process
  API_RATE_LIMIT: z.coerce.number().int().positive().default(600),
  // Accounts given a temporary password must replace it before doing anything else.
  FORCE_PASSWORD_CHANGE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(30),
});

// Render says where it serves the app, so these two need not be typed in there.
const source = { ...process.env };
if (source.RENDER_EXTERNAL_URL) {
  source.APP_URL ||= source.RENDER_EXTERNAL_URL;
  source.CORS_ORIGINS ||= source.APP_URL;
}
const parsed = schema.safeParse(source);
if (!parsed.success) {
  const names = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment. ${names}. Run "npm run setup:env" or see backend/.env.example.`);
}
export const env = parsed.data;
