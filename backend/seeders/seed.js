import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../src/config/db.js';
import { BCRYPT_ROUNDS } from '../src/services/auth.service.js';
import { ROLES } from './roles.js';
import { seedRbac } from './rbac.js';

const input = z
  .object({ SEED_ADMIN_EMAIL: z.email(), SEED_ADMIN_PASSWORD: z.string().min(8) })
  .parse(process.env);
const email = input.SEED_ADMIN_EMAIL.toLowerCase();

await seedRbac(prisma);
const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
// An existing account is left untouched, so re-seeding never resets a password,
// unless SEED_ADMIN_RESET=true asks for exactly that (it also lifts a lock).
const passwordHash = await bcrypt.hash(input.SEED_ADMIN_PASSWORD, BCRYPT_ROUNDS);
const reset = process.env.SEED_ADMIN_RESET === 'true';
const user = await prisma.user.upsert({
  where: { email },
  update: reset ? { passwordHash, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null } : {},
  create: { email, fullName: 'Super Admin', passwordHash },
});
await prisma.userRole.upsert({
  where: { userId_roleId: { userId: user.id, roleId: role.id } },
  update: {},
  create: { userId: user.id, roleId: role.id },
});
console.log(`Seeded ${ROLES.length} roles and Super Admin ${email}`);
await prisma.$disconnect();
