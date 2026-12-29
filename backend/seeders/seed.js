import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../src/config/db.js';
import { BCRYPT_ROUNDS } from '../src/services/auth.service.js';
import { ROLES } from './roles.js';
import { seedRbac } from './rbac.js';

const input = z
  .object({ SEED_ADMIN_EMAIL: z.email(), SEED_ADMIN_PASSWORD: z.string().min(12) })
  .parse(process.env);
const email = input.SEED_ADMIN_EMAIL.toLowerCase();

await seedRbac(prisma);
const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
// An existing account is left untouched, so re-seeding never resets a password.
const user = await prisma.user.upsert({
  where: { email },
  update: {},
  create: { email, fullName: 'Super Admin', passwordHash: await bcrypt.hash(input.SEED_ADMIN_PASSWORD, BCRYPT_ROUNDS) },
});
await prisma.userRole.upsert({
  where: { userId_roleId: { userId: user.id, roleId: role.id } },
  update: {},
  create: { userId: user.id, roleId: role.id },
});
console.log(`Seeded ${ROLES.length} roles and Super Admin ${email}`);
await prisma.$disconnect();
