import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { seedRbac } from '../seeders/rbac.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tokens = {};
let temple, fund, category;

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
const gift = (extra) => ({ date: DAY, amount: '5000', method: 'CASH', fundId: fund.id, donorName: 'Ravi', idempotencyKey: randomUUID(), ...extra });

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p6.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p6.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P6', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'FES', name: 'Festival Temple' })).body.data;
  for (const [who, code] of [['treasurer', 'TREASURER'], ['trustee', 'TRUSTEE'], ['auditor', 'AUDITOR']]) {
    expect((await post('root', '/users', { email: `${who}@p6.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p6.local`);
  }
  fund = (await ok(get('treasurer', '/funds')))[0];
  category = (await ok(get('treasurer', '/expense-categories'))).find((c) => c.name === 'Festival');
});
afterAll(() => prisma.$disconnect());

describe('festivals', () => {
  it('gathers income, spending and budget, then settles', async () => {
    const festival = await ok(post('treasurer', '/festivals', { name: 'Panguni Uthiram', startDate: DAY, endDate: DAY }));
    const path = `/festivals/${festival.id}`;
    await ok(call('treasurer', 'put', at(`${path}/budget`), { lines: [{ categoryId: category.id, amount: '8000' }] }));
    const sponsor = await ok(post('treasurer', `${path}/sponsors`, { name: 'Lakshmi Stores', pledged: '10000' }));
    await ok(post('treasurer', `${path}/volunteers`, { name: 'Kumar', duty: 'Annadanam' }));
    await ok(post('treasurer', '/events', { festivalId: festival.id, name: 'Car procession', date: DAY, startTime: '18:00' }));
    await ok(post('treasurer', '/donations', gift({ festivalId: festival.id, sponsorId: sponsor.id })));

    const expense = await ok(post('treasurer', '/expenses', { date: DAY, categoryId: category.id, payeeName: 'Decorator', description: 'Car decoration', amount: '3000', festivalId: festival.id }));
    await ok(post('treasurer', `/expenses/${expense.id}/submit`));
    expect((await post('treasurer', `${path}/settle`)).body.error.code).toBe('EXPENSES_PENDING');
    await ok(post('trustee', `/expenses/${expense.id}/approve`));
    await ok(post('treasurer', `/expenses/${expense.id}/payments`, { date: DAY, amount: '3000', method: 'CASH', idempotencyKey: randomUUID() }));

    const view = await ok(get('auditor', path));
    expect(view).toMatchObject({ income: '5000', expense: '3000', balance: '2000' });
    expect(view.sponsors[0].received).toBe('5000');
    expect(view.budget.find((b) => b.categoryId === category.id)).toMatchObject({ budgeted: '8000', actual: '3000' });
    const month = await ok(get('auditor', `/calendar?month=${DAY.slice(0, 7)}`));
    expect([month.festivals.length, month.events[0].name]).toEqual([1, 'Car procession']);

    await ok(post('trustee', `${path}/settle`));
    expect((await post('treasurer', '/donations', gift({ festivalId: festival.id }))).body.error.code).toBe('FESTIVAL_CLOSED');
    expect((await post('treasurer', `${path}/volunteers`, { name: 'x', duty: 'y' })).body.error.code).toBe('FESTIVAL_CLOSED');
    await ok(post('trustee', `${path}/reopen`, { reason: 'late receipt' }));
    expect((await post('treasurer', `${path}/cancel`, { reason: 'x' })).status).toBe(409);
    expect((await post('auditor', '/festivals', {})).status).toBe(403);
    expect((await post('treasurer', '/donations', gift({ sponsorId: sponsor.id }))).status).toBe(400);
  });
});

describe('festival planning details', () => {
  it('keeps venue, coordinator, sponsored item, shift and event in charge', async () => {
    const base = { name: 'Details', startDate: DAY, endDate: DAY };
    expect((await post('treasurer', '/festivals', { ...base, coordinatorPhone: 'x' })).status).toBe(400);
    expect((await post('treasurer', '/festivals', { ...base, expectedDevotees: '0' })).status).toBe(400);
    const f = await ok(post('treasurer', '/festivals', { ...base, venue: 'Car street', coordinatorName: 'Mani', coordinatorPhone: '9840000000', expectedDevotees: '750', permissionNumber: 'P-9' }));
    await ok(post('treasurer', `/festivals/${f.id}/sponsors`, { name: 'Stores', pledged: '100', item: 'Flowers' }));
    await ok(post('treasurer', `/festivals/${f.id}/volunteers`, { name: 'Ravi', duty: 'Queue', shift: 'Evening' }));
    await ok(post('treasurer', '/events', { festivalId: f.id, name: 'Procession', date: DAY, inCharge: 'Kala' }));
    const view = await ok(get('treasurer', `/festivals/${f.id}`));
    expect(view).toMatchObject({ venue: 'Car street', coordinatorName: 'Mani', expectedDevotees: 750, permissionNumber: 'P-9' });
    expect([view.sponsors[0].item, view.volunteers[0].shift, view.events[0].inCharge]).toEqual(['Flowers', 'Evening', 'Kala']);
    const cleared = await ok(call('treasurer', 'patch', at(`/festivals/${f.id}`), { ...base, venue: '', expectedDevotees: '' }));
    expect(cleared).toMatchObject({ venue: null, expectedDevotees: null });
  });
});
