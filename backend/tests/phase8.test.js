import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { seedRbac } from '../seeders/rbac.js';
import { closePdfBrowser } from '../src/services/pdf.service.js';
import { safeCell } from '../src/services/export.service.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tokens = {};
let temple;

const call = async (who, method, path, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};
const at = (path) => `/temples/${temple.id}${path}`;
const post = (who, path, body) => call(who, 'post', at(path), body ?? {});
const get = (who, path) => call(who, 'get', at(path));
const ok = async (promise) => {
  const res = await promise;
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return res.body.data;
};
async function signIn(who, email) {
  tokens[who] = (await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD })).body.data.accessToken;
}

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p8.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p8.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P8', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'REP', name: 'அருள்மிகு Report Temple' })).body.data;
  for (const [who, code] of [['treasurer', 'TREASURER'], ['agent', 'COLLECTION_AGENT']]) {
    expect((await post('root', '/users', { email: `${who}@p8.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p8.local`);
  }
  const fund = (await ok(get('treasurer', '/funds')))[0];
  await ok(post('treasurer', '/donations', { date: DAY, amount: '750', method: 'CASH', fundId: fund.id, donorName: '=HYPERLINK("x")', idempotencyKey: randomUUID() }));
});
afterAll(async () => {
  await closePdfBrowser();
  await prisma.$disconnect();
});

describe('reports and dashboard', () => {
  it('runs every report it lists', async () => {
    const list = await ok(get('treasurer', '/reports'));
    expect(list.length).toBeGreaterThanOrEqual(16);
    for (const r of list.filter((x) => !x.params.some((p) => ['accountId', 'bankAccountId'].includes(p)))) {
      const result = await ok(get('treasurer', `/reports/${r.key}`));
      expect(result.columns.length, r.key).toBeGreaterThan(1);
    }
    expect((await ok(get('treasurer', '/reports/daily-collection'))).totals.amount).toBe('750');
  });

  it('exports CSV without live formulas, and Excel and PDF', async () => {
    expect(['=1+1', '+a', '@x', '-b', '-12.50'].map(safeCell)).toEqual(["'=1+1", "'+a", "'@x", "'-b", '-12.50']);
    const csv = await get('treasurer', '/reports/donations?format=csv');
    expect(csv.headers['content-disposition']).toContain('donations.csv');
    expect(csv.text).toContain(`"'=HYPERLINK(""x"")"`);
    for (const [format, magic] of [['xlsx', 'PK'], ['pdf', '%PDF']]) {
      const file = await request(app).get(`/api/v1${at(`/reports/donations?format=${format}`)}`).set('Authorization', `Bearer ${tokens.treasurer}`)
        .buffer().parse((r, done) => { const c = []; r.on('data', (x) => c.push(x)); r.on('end', () => done(null, Buffer.concat(c))); });
      expect(file.body.subarray(0, magic.length).toString()).toBe(magic);
    }
  }, 60_000);

  it('gives live figures and keeps agents out', async () => {
    const d = await ok(get('treasurer', '/dashboard'));
    expect(d.figures).toMatchObject({ income: '750', surplus: '750', cash: '750', donations: '750', chitOutstanding: '0' });
    expect(d.months.at(-1)).toMatchObject({ month: DAY.slice(0, 7), income: '750' });
    expect((await get('agent', '/dashboard')).status).toBe(403);
    expect((await get('agent', '/reports/donations')).status).toBe(403);
    expect((await ok(get('agent', '/reports'))).map((r) => r.key)).toEqual(['festivals']);
  });
});

describe('report details', () => {
  it('carries the new columns without changing totals', async () => {
    const keys = async (path) => (await ok(get('treasurer', path))).columns.map((c) => c.key);
    expect(await keys('/reports/donations')).toEqual(expect.arrayContaining(['phone', 'inNameOf', 'method', 'reference']));
    expect(await keys('/reports/cash-book')).toContain('reference');
    expect(await keys('/reports/donors')).toEqual(expect.arrayContaining(['memberCode', 'email']));
    expect(await keys('/reports/pending-sandha')).toEqual(expect.arrayContaining(['collector', 'day']));
    expect(await keys('/reports/expenses')).toContain('dueDate');
    const donations = await ok(get('treasurer', '/reports/donations'));
    expect(donations.rows[0]).toMatchObject({ method: 'Cash', amount: '750' });
    expect(donations.totals.amount).toBe('750');
  });
});
