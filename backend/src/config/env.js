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
  API_RATE_LIMIT: z.coerce.number().int().positive().default(600),
  // Accounts given a temporary password must replace it before doing anything else.
  FORCE_PASSWORD_CHANGE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(30),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const names = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment. ${names}. Run "npm run setup:env" or see backend/.env.example.`);
}
export const env = parsed.data;
