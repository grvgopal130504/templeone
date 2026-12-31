import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

vi.hoisted(() => { process.env.FORCE_PASSWORD_CHANGE = 'true'; });
const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/db.js');
const { seedRbac } = await import('../seeders/rbac.js');

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const NEXT = 'Battery-Staple-43';
const api = (method, path, token, body) => {
  const req = request(app)[method](`/api/v1${path}`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return body ? req.send(body) : req;
};
const login = async (email, password) => (await api('post', '/auth/login', null, { email, password })).body.data;
let root, temple, other;

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p9.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  root = (await login('root@p9.local', PASSWORD)).accessToken;
  const org = (await api('post', '/organisations', root, { name: 'Org P9', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  const make = async (code) => (await api('post', '/temples', root, { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code, name: code })).body.data;
  temple = await make('SEC');
  other = await make('OTH');
  expect((await api('post', `/temples/${temple.id}/users`, root, { email: 't@p9.local', role: 'TREASURER', fullName: 'T', password: PASSWORD })).status).toBe(201);
});
afterAll(() => prisma.$disconnect());

describe('temporary passwords', () => {
  it('open nothing until replaced, and an admin reset brings the rule back', async () => {
    const first = await login('t@p9.local', PASSWORD);
    expect(first.user.mustChangePassword).toBe(true);
    const blocked = await api('get', `/temples/${temple.id}/members`, first.accessToken);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await api('get', '/auth/me', first.accessToken)).status).toBe(200);
    const changed = await api('post', '/auth/change-password', first.accessToken, { currentPassword: PASSWORD, password: NEXT });
    const token = changed.body.data.accessToken;
    expect((await api('get', `/temples/${temple.id}/members`, token)).status).toBe(200);

    expect((await api('post', `/users/${first.user.id}/password`, token, { password: PASSWORD })).status).toBe(403);
    expect((await api('post', `/users/${first.user.id}/password`, root, { password: PASSWORD })).status).toBe(200);
    expect((await api('get', `/temples/${temple.id}/members`, token)).status).toBe(401);
    expect((await login('t@p9.local', PASSWORD)).user.mustChangePassword).toBe(true);
  });
});

describe('temple isolation across the later modules', () => {
  it('refuses another temple everywhere', async () => {
    const first = await login('t@p9.local', PASSWORD);
    const token = (await api('post', '/auth/change-password', first.accessToken, { currentPassword: PASSWORD, password: NEXT })).body.data.accessToken;
    for (const path of ['chit/groups', 'festivals', 'calendar?month=2026-01', 'vouchers', 'financial-years', 'cash-counts', 'dashboard', 'reports', 'reports/audit', 'reports/trial-balance?format=csv']) {
      expect((await api('get', `/temples/${other.id}/${path}`, token)).status, path).toBe(404);
      expect((await api('get', `/temples/${other.id}/${path}`)).status, path).toBe(401);
    }
  });
});
