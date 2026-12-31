import { PrismaPg } from '@prisma/adapter-pg';
import prismaClient from '@prisma/client';
import { env } from './env.js';

const { PrismaClient } = prismaClient;
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  // A serverless database (Neon) may need a few seconds to wake; the 2 s default is too short for that.
  transactionOptions: { maxWait: 10_000, timeout: 15_000 },
});
