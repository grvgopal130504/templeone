// Creates .env files with random secrets. Never overwrites an existing file.
import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const secret = (n = 24) => randomBytes(n).toString('hex');

if (existsSync(file('.env')) || existsSync(file('backend/.env'))) {
  console.log('.env already exists, nothing changed.');
  process.exit(0);
}
const db = secret();
// Set POSTGRES_PORT before running if 5432 is already taken on this machine.
const port = process.env.POSTGRES_PORT || '5432';
const admin = 'Admin@123'; // matches the default filled in on the login page
writeFileSync(file('.env'), `POSTGRES_PASSWORD=${db}\nPOSTGRES_PORT=${port}\n`);
writeFileSync(file('backend/.env'), `NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://nexora:${db}@127.0.0.1:${port}/nexora
TEST_DATABASE_URL=postgresql://nexora:${db}@127.0.0.1:${port}/nexora_test
JWT_ACCESS_SECRET=${secret(48)}
CORS_ORIGINS=http://localhost:5173
APP_URL=http://localhost:5173
COOKIE_SECURE=true
SEED_ADMIN_EMAIL=admin@nexora.com
SEED_ADMIN_PASSWORD=${admin}
`);
console.log('Created .env and backend/.env');
console.log(`Super Admin sign-in: admin@nexora.com / ${admin}  (also in backend/.env)`);
