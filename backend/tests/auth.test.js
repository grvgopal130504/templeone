import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { outbox } from '../src/services/mail.service.js';
import { requireRole } from '../src/middleware/auth.js';
import { MAX_FAILED_LOGINS } from '../src/services/auth.service.js';
import { sha256 } from '../src/utils/crypto.js';
import { seedRbac } from '../seeders/rbac.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const api = (path) => `/api/v1${path}`;

async function makeUser(email, roleCode = 'MEMBER') {
  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  return prisma.user.create({
    data: { email, fullName: 'Test User', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } },
  });
}
const login = (email, password = PASSWORD) => request(app).post(api('/auth/login')).send({ email, password });
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
const refresh = (cookie) => request(app).post(api('/auth/refresh')).set('Cookie', cookie);
const me = (token) => request(app).get(api('/auth/me')).set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
  await seedRbac(prisma);
  await makeUser('admin@test.local', 'SUPER_ADMIN');
  await makeUser('member@test.local');
});
afterAll(() => prisma.$disconnect());

describe('login', () => {
  it('returns an access token and a protected refresh cookie, storing only its hash', async () => {
    const res = await login('ADMIN@test.local');
    expect(res.status).toBe(200);
    expect(res.body.data.user.roles).toEqual(['SUPER_ADMIN']);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const header = res.headers['set-cookie'][0];
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/v1/auth']) expect(header).toContain(flag);
    const raw = cookieOf(res).split('=')[1];
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash: raw } })).toBeNull();
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } })).not.toBeNull();
    expect((await me(res.body.data.accessToken)).body.data.email).toBe('admin@test.local');
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const a = await login('admin@test.local', 'nope');
    const b = await login('ghost@test.local', 'nope');
    expect(a.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });

  it('validates input', async () => {
    const res = await request(app).post(api('/auth/login')).send({ email: 'bad', extra: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('locks the account after repeated failures', async () => {
    await makeUser('lock@test.local');
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) await login('lock@test.local', 'wrong');
    expect((await login('lock@test.local')).status).toBe(401);
  });

  it('rejects a foreign origin', async () => {
    const res = await login('admin@test.local').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
  });
});

describe('sessions', () => {
  it('rotates the refresh token and revokes the family when an old one is replayed', async () => {
    const first = cookieOf(await login('member@test.local'));
    const rotated = await refresh(first);
    expect(rotated.status).toBe(200);
    const second = cookieOf(rotated);
    expect(second).not.toBe(first);
    expect((await refresh(first)).status).toBe(401);
    expect((await refresh(second)).status).toBe(401);
  });

  it('lets only one of two concurrent refreshes succeed', async () => {
    const cookie = cookieOf(await login('member@test.local'));
    const statuses = (await Promise.all([refresh(cookie), refresh(cookie)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 401]);
  });

  it('logout ends the session', async () => {
    const cookie = cookieOf(await login('member@test.local'));
    expect((await request(app).post(api('/auth/logout')).set('Cookie', cookie)).status).toBe(200);
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('rejects missing, forged and deactivated-user tokens', async () => {
    const user = await makeUser('off@test.local');
    const { accessToken } = (await login('off@test.local')).body.data;
    expect((await request(app).get(api('/auth/me'))).status).toBe(401);
    expect((await me(jwt.sign({ ver: 0 }, 'x'.repeat(32), { subject: user.id }))).status).toBe(401);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    expect((await me(accessToken)).status).toBe(401);
  });
});

describe('password reset', () => {
  it('is single use, ends old sessions and changes the password', async () => {
    await makeUser('reset@test.local');
    const session = await login('reset@test.local');
    expect((await request(app).post(api('/auth/forgot-password')).send({ email: 'reset@test.local' })).status).toBe(200);
    const token = outbox.at(-1).link.split('#token=')[1];
    const body = { token, password: 'Brand-New-Pass-9' };
    expect((await request(app).post(api('/auth/reset-password')).send(body)).status).toBe(200);
    expect((await request(app).post(api('/auth/reset-password')).send(body)).status).toBe(400);
    expect((await refresh(cookieOf(session))).status).toBe(401);
    expect((await me(session.body.data.accessToken)).status).toBe(401);
    expect((await login('reset@test.local')).status).toBe(401);
    expect((await login('reset@test.local', body.password)).status).toBe(200);
  });

  it('does not reveal unknown accounts', async () => {
    const before = outbox.length;
    const res = await request(app).post(api('/auth/forgot-password')).send({ email: 'nobody@test.local' });
    expect(res.status).toBe(200);
    expect(outbox.length).toBe(before);
  });
});

describe('permissions, audit and health', () => {
  it('shows system counts to Super Admin only, and only own activity', async () => {
    const summary = async (email) => {
      const { accessToken, user } = (await login(email)).body.data;
      const res = await request(app).get(api('/dashboard/summary')).set('Authorization', `Bearer ${accessToken}`);
      return { data: res.body.data, user };
    };
    const admin = await summary('admin@test.local');
    const member = await summary('member@test.local');
    expect(admin.data.system.activeUsers).toBeGreaterThan(0);
    expect(member.data.system).toBeNull();
    const ids = member.data.activity.map((a) => a.id);
    const rows = await prisma.auditLog.findMany({ where: { id: { in: ids } } });
    expect(rows.every((r) => r.actorId === member.user.id)).toBe(true);
  });

  it('requireRole blocks other roles', () => {
    const guard = requireRole('SUPER_ADMIN');
    expect(() => guard({ user: { roles: ['AUDITOR'] } }, {}, () => {})).toThrow(/permission/);
    let passed = false;
    guard({ user: { roles: ['SUPER_ADMIN'] } }, {}, () => (passed = true));
    expect(passed).toBe(true);
  });

  it('keeps the audit log append-only', async () => {
    await expect(prisma.auditLog.updateMany({ data: { action: 'tampered' } })).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow(/append-only/);
  });

  it('rolls back a transaction together with its audit row', async () => {
    const count = () => prisma.auditLog.count({ where: { action: 'test.rollback' } });
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.auditLog.create({ data: { action: 'test.rollback' } });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await count()).toBe(0);
  });

  it('matches the Prisma schema column for column', async () => {
    const { Prisma } = (await import('@prisma/client')).default;
    const rows = await prisma.$queryRaw`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`;
    const inDb = rows.map((r) => `${r.table_name}.${r.column_name}`).sort();
    const inSchema = Prisma.dmmf.datamodel.models
      .flatMap((m) => m.fields.filter((f) => f.kind !== 'object').map((f) => `${m.dbName}.${f.dbName ?? f.name}`))
      .sort();
    expect(inDb).toEqual(inSchema);
  });

  it('welcomes a visitor at the bare backend address', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Welcome');
  });

  it('health check and unknown route', async () => {
    expect((await request(app).get(api('/health'))).body.data.status).toBe('ok');
    expect((await request(app).get(api('/nope'))).body.error.code).toBe('NOT_FOUND');
  });
});
