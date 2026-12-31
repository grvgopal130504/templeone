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

const call = (who, method, path, body) => {
  const req = request(app)[method](`/api/v1/temples/${temple.id}${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};
const post = (who, path, body) => call(who, 'post', path, body ?? {});
const get = (who, path) => call(who, 'get', path);
const ok = async (promise) => {
  const res = await promise;
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return res.body.data;
};
const gift = (extra) => ({ date: DAY, amount: '500', method: 'CASH', fundId: fund.id, donorName: 'Ravi', idempotencyKey: randomUUID(), ...extra });
const signIn = async (who, email) => {
  tokens[who] = (await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD })).body.data.accessToken;
};

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@fx.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@fx.local');
  const root = (path, body) => request(app).post(`/api/v1${path}`).set('Authorization', `Bearer ${tokens.root}`).send(body);
  const org = (await root('/organisations', { name: 'Org FX', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await root('/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'FIX', name: 'Fix Temple' })).body.data;
  for (const [who, code] of [['treasurer', 'TREASURER'], ['trustee', 'TRUSTEE']]) {
    await ok(post('root', '/users', { email: `${who}@fx.local`, role: code, fullName: who, password: PASSWORD }));
    await signIn(who, `${who}@fx.local`);
  }
  fund = (await ok(get('treasurer', '/funds')))[0];
  category = (await ok(get('treasurer', '/expense-categories')))[0];
});
afterAll(() => prisma.$disconnect());

describe('audit fixes', () => {
  it('keeps trust details on an organisation and checks them', async () => {
    const send = (body) => request(app).post('/api/v1/organisations').set('Authorization', `Bearer ${tokens.root}`).send(body);
    const details = { name: 'Org Details', type: 'SOCIETY', contactPerson: 'S. Devi', phone: '9840099999', city: 'Salem', district: 'Salem', state: 'Tamil Nadu' };
    expect((await send({ name: 'Only a name' })).status).toBe(400);
    expect((await send({ ...details, pan: 'WRONG' })).status).toBe(400);
    expect((await send({ ...details, registrationDate: '2999-01-01' })).status).toBe(400);
    const res = await send({ ...details, pan: 'abcde1234f', registrationDate: '2015-04-01', email: '' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ type: 'SOCIETY', pan: 'ABCDE1234F', registrationDate: '2015-04-01', email: null });
  });

  it('keeps temple details and leaves the category alone on a partial update', async () => {
    const patch = (body) => request(app).patch(`/api/v1/temples/${temple.id}`).set('Authorization', `Bearer ${tokens.root}`).send(body);
    expect((await patch({ establishedYear: '2999' })).status).toBe(400);
    expect((await patch({ mainDeity: '' })).status).toBe(400);
    expect((await patch({ category: 'AMMAN', establishedYear: '1850', hrceNumber: '' })).body.data).toMatchObject({ category: 'AMMAN', establishedYear: 1850, hrceNumber: null });
    expect((await patch({ hundiMinWitnesses: 2 })).body.data.category).toBe('AMMAN');
  });

  it('records who operates a bank account and checks the details', async () => {
    const account = { bankName: 'Canara Bank', branch: 'Town', accountName: 'Annadanam', accountNumber: '424242424242', ifsc: 'CNRB0000123', signatories: 'Chair and Treasurer' };
    expect((await post('root', '/bank-accounts', { ...account, signatories: '' })).status).toBe(400);
    expect((await post('root', '/bank-accounts', { ...account, upiId: 'not-upi' })).status).toBe(400);
    const saved = await ok(post('root', '/bank-accounts', { ...account, accountType: 'FIXED_DEPOSIT', openedOn: '2024-06-01' }));
    expect(saved).toMatchObject({ accountType: 'FIXED_DEPOSIT', openedOn: '2024-06-01', signatories: 'Chair and Treasurer' });
  });

  it('ends temple access after its last day', async () => {
    const grant = (extra) => post('root', '/users', { email: 'temp-auditor@fx.local', role: 'AUDITOR', fullName: 'Temp', password: PASSWORD, ...extra });
    expect((await grant({ validUntil: '2020-01-01' })).status).toBe(400);
    const given = await ok(grant({ validUntil: '2999-01-01', phone: '9840011111', note: 'Annual audit' }));
    await signIn('temp', 'temp-auditor@fx.local');
    await request(app).post('/api/v1/auth/change-password').set('Authorization', `Bearer ${tokens.temp}`).send({ currentPassword: PASSWORD, password: PASSWORD });
    await signIn('temp', 'temp-auditor@fx.local');
    expect((await get('temp', '/members')).status).toBe(200);
    expect((await grant({})).status).toBe(409);
    await prisma.userTempleAccess.updateMany({ where: { userId: given.userId }, data: { validUntil: new Date('2020-01-01T00:00:00Z') } });
    expect((await get('temp', '/members')).status).not.toBe(200);
    expect((await ok(get('root', '/users'))).find((u) => u.userId === given.userId)).toMatchObject({ expired: true, note: 'Annual audit', phone: '9840011111' });
    await ok(grant({}));
    expect((await get('temp', '/members')).status).toBe(200);
  });

  it('keeps a member\'s temple details and asks for the gender', async () => {
    expect((await post('root', '/members', { name: 'No Gender' })).status).toBe(400);
    const saved = await ok(post('root', '/members', { name: 'Devotee', gender: 'MALE', nakshatram: 'ROHINI', rasi: 'RISHABAM', maritalStatus: 'MARRIED', weddingDate: '2010-05-20', bloodGroup: 'O+' }));
    expect(saved).toMatchObject({ nakshatram: 'ROHINI', weddingDate: '2010-05-20', bloodGroup: 'O+' });
    expect((await post('root', '/members', { name: 'Bad Star', gender: 'MALE', nakshatram: 'NOPE' })).status).toBe(400);
  });

  it('offers a new bank account to vouchers and the bank book at once', async () => {
    const bank = await ok(post('root', '/bank-accounts', { bankName: 'New Bank', accountName: 'T', accountNumber: '777766665555', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer' }));
    expect((await ok(get('treasurer', '/accounts'))).some((a) => a.name.startsWith('New Bank'))).toBe(true);
    await ok(get('treasurer', `/reports/bank-book?bankAccountId=${bank.id}`));
    await ok(get('treasurer', '/reports/cash-book'));
  });

  it('renames an account and lists donors without anonymous gifts', async () => {
    const [account] = await ok(get('treasurer', '/accounts'));
    await ok(call('root', 'patch', `/accounts/${account.id}`, { name: 'Renamed' }));
    await ok(post('treasurer', '/donations', gift({ donorPhone: '9' })));
    await ok(post('treasurer', '/donations', gift({ donorPhone: '9' })));
    await ok(post('treasurer', '/donations', gift({ anonymous: true })));
    expect(await ok(get('treasurer', '/donors'))).toMatchObject([{ name: 'Ravi', count: 2, amount: '1000' }]);
    expect((await ok(get('treasurer', '/reports/donations'))).rows[0].category).toBe(fund.name);
  });

  it('will not resume a Sandha plan over missed months', async () => {
    const member = await ok(post('root', '/members', { gender: 'MALE', name: 'Payer' }));
    const start = `${Number(DAY.slice(0, 4)) - 1}-01-01`;
    const plan = await ok(post('treasurer', '/subscriptions', { memberId: member.id, kind: 'MONTHLY', name: 'P', amount: '10', startDate: start, endDate: start }));
    const res = await call('treasurer', 'patch', `/subscriptions/${plan.id}`, { isActive: true });
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('protects a settled festival and reports vendor part payments', async () => {
    const festival = await ok(post('treasurer', '/festivals', { name: 'F', startDate: DAY, endDate: DAY }));
    const receipt = await ok(post('treasurer', '/donations', gift({ festivalId: festival.id })));
    await ok(post('trustee', `/festivals/${festival.id}/settle`));
    const res = await post('treasurer', `/receipts/${receipt.id}/cancel`, { reason: 'x' });
    expect(res.body.error?.code).toBe('FESTIVAL_CLOSED');
    expect((await ok(get('treasurer', `/reports/festival-statement?festivalId=${festival.id}`))).totals.income).toBe('500');

    const vendor = await ok(post('treasurer', '/vendors', { name: 'Priest One', kind: 'PRIEST' }));
    expect(vendor.kind).toBe('PRIEST');
    const bill = await ok(post('treasurer', '/expenses', { date: DAY, categoryId: category.id, vendorId: vendor.id, description: 'Fee', amount: '100' }));
    await ok(post('treasurer', `/expenses/${bill.id}/submit`));
    await ok(post('trustee', `/expenses/${bill.id}/approve`));
    await ok(post('treasurer', `/expenses/${bill.id}/payments`, { date: DAY, amount: '40', method: 'CASH', idempotencyKey: randomUUID() }));
    expect((await ok(get('treasurer', '/reports/vendors'))).totals).toMatchObject({ paid: '40', unpaid: '60' });
  });

  it('lists the records behind each dashboard figure, adding up to the figure', async () => {
    const board = await ok(get('treasurer', '/dashboard'));
    const drill = (query) => ok(get('treasurer', `/dashboard/drill?${query}`));
    for (const kind of ['income', 'expense', 'surplus', 'cash', 'bank', 'donations']) {
      expect(Number((await drill(`kind=${kind}`)).total), kind).toBe(Number(board.figures[kind]));
    }
    for (const head of board.incomeHeads) expect((await drill(`kind=income&key=${head.id}`)).total).toBe(head.amount);
    for (const { method, amount } of board.methods) expect((await drill(`kind=method&key=${method}`)).total).toBe(amount);
    const month = board.months.at(-1);
    expect(Number((await drill(`kind=collections&month=${month.month}`)).total)).toBe(Number(month.collections));
    expect(Number((await drill('kind=sandha')).total)).toBe(Number(board.figures.sandhaDue));
    expect((await call('treasurer', 'get', '/dashboard/drill?kind=nope')).status).toBe(400);
  });

  it('records receipt details, masks the PAN and keeps anonymous gifts blank', async () => {
    const send = (extra) => post('treasurer', '/donations', gift({ donorName: 'Kala', ...extra }));
    expect((await send({ donorPan: 'BAD' })).status).toBe(400);
    const saved = await ok(send({ donorPan: 'abcde1234f', inNameOf: 'Late Murugan', remarks: 'Archana' }));
    expect(saved).toMatchObject({ inNameOf: 'Late Murugan', remarks: 'Archana' });
    expect(saved.donation.donorPan).toBe('••••••234F');
    const hidden = await ok(send({ anonymous: true, donorPan: 'ABCDE1234F', inNameOf: 'Someone' }));
    expect(hidden.inNameOf).toBeNull();
    expect(hidden.donation.donorPan).toBeNull();
  });

  it('keeps the collector, collection day and remarks of a Sandha plan', async () => {
    const member = await prisma.member.findFirst({ where: { templeId: temple.id } });
    const base = { memberId: member.id, kind: 'MONTHLY', name: 'Follow up', amount: '10', startDate: '2026-01-01' };
    expect((await post('treasurer', '/subscriptions', { ...base, collectorId: '00000000-0000-4000-8000-000000000000' })).status).toBe(400);
    expect((await post('treasurer', '/subscriptions', { ...base, collectionDay: '31' })).status).toBe(400);
    const [collector] = await ok(call('treasurer', 'get', '/subscription-collectors'));
    const plan = await ok(post('treasurer', '/subscriptions', { ...base, collectorId: collector.id, collectionDay: '5', remarks: 'Evenings only' }));
    const find = async () => (await ok(call('treasurer', 'get', '/subscriptions'))).find((p) => p.id === plan.id);
    expect(await find()).toMatchObject({ collectorName: collector.fullName, collectionDay: 5, remarks: 'Evenings only' });
    await ok(call('treasurer', 'patch', `/subscriptions/${plan.id}`, { collectorId: '', collectionDay: '', remarks: '' }));
    expect(await find()).toMatchObject({ collectorName: null, collectionDay: null, remarks: null });
  });

  it('keeps a fund target and campaign period, and checks their order', async () => {
    const base = { name: 'Roof repair', kind: 'BUILDING' };
    expect((await post('treasurer', '/funds', { ...base, startDate: '2026-05-01', endDate: '2026-04-01' })).status).toBe(400);
    const saved = await ok(post('treasurer', '/funds', { ...base, description: 'New roof', targetAmount: '250000', startDate: '2026-04-01', endDate: '2027-03-31' }));
    expect(saved).toMatchObject({ targetAmount: '250000', startDate: '2026-04-01', endDate: '2027-03-31' });
    expect((await call('treasurer', 'patch', `/funds/${saved.id}`, { endDate: '2026-03-01' })).status).toBe(400);
    const cleared = await ok(call('treasurer', 'patch', `/funds/${saved.id}`, { targetAmount: '', startDate: '', endDate: '' }));
    expect(cleared).toMatchObject({ targetAmount: null, startDate: null, endDate: null, description: 'New roof' });
  });

  it('lists a donor with email, masked PAN, funds and first gift', async () => {
    const send = (extra) => post('treasurer', '/donations', gift({ donorName: 'Selvi Donor', donorPhone: '9000011111', ...extra }));
    expect((await send({ donorEmail: 'nope' })).status).toBe(400);
    await ok(send({ donorEmail: 'Selvi@Example.com', donorPan: 'ABCDE9876K' }));
    await ok(send({}));
    await ok(send({ anonymous: true, donorEmail: 'hidden@example.com' }));
    const donors = await ok(call('treasurer', 'get', '/donors'));
    const selvi = donors.find((d) => d.name === 'Selvi Donor');
    expect(selvi).toMatchObject({ email: 'selvi@example.com', pan: '••••••876K', count: 2, first: DAY, last: DAY, memberCode: null });
    expect(selvi.funds.map((f) => f.name)).toEqual([fund.name]);
    expect(JSON.stringify(donors)).not.toContain('hidden@example.com');
  });

  it('keeps Hundi box details and keeps the seal fixed', async () => {
    const box = { code: 'D1', location: 'East gate', sealNumber: 'DET-1' };
    expect((await post('root', '/hundi/boxes', { ...box, purpose: 'OTHER' })).status).toBe(400);
    const saved = await ok(post('root', '/hundi/boxes', { ...box, purpose: 'ANNADANAM', openingFrequency: 'MONTHLY', installedOn: '2026-01-15', remarks: 'Steel' }));
    expect(saved).toMatchObject({ purpose: 'ANNADANAM', openingFrequency: 'MONTHLY', installedOn: '2026-01-15', remarks: 'Steel' });
    expect((await call('root', 'patch', `/hundi/boxes/${saved.id}`, { sealNumber: 'DET-2' })).status).toBe(400);
    await ok(call('root', 'patch', `/hundi/boxes/${saved.id}`, { purpose: '', installedOn: '' }));
    const listed = (await ok(call('root', 'get', '/hundi/boxes'))).find((b) => b.id === saved.id);
    expect(listed).toMatchObject({ purpose: null, installedOn: null, openingFrequency: 'MONTHLY', lastOpened: null });
  });

  it('keeps expense follow-up details and checks the due date', async () => {
    const base = { date: DAY, categoryId: category.id, payeeName: 'Kumar', description: 'Painting', amount: '900' };
    expect((await post('treasurer', '/expenses', { ...base, dueDate: '2020-01-01' })).status).toBe(400);
    const saved = await ok(post('treasurer', '/expenses', { ...base, dueDate: DAY, priority: 'URGENT', requestedBy: 'Festival committee', remarks: 'Before Friday' }));
    expect(saved).toMatchObject({ dueDate: DAY, priority: 'URGENT', requestedBy: 'Festival committee', remarks: 'Before Friday' });
    const edited = await ok(call('treasurer', 'patch', `/expenses/${saved.id}`, base));
    expect(edited).toMatchObject({ dueDate: null, priority: 'NORMAL', requestedBy: null, remarks: null });
  });

  it('validates vendor bank details and masks them from readers and the audit log', async () => {
    const base = { name: 'Detail Traders' };
    expect((await post('root', '/vendors', { ...base, accountNumber: '1234567890' })).status).toBe(400);
    expect((await post('root', '/vendors', { ...base, pan: 'BAD' })).status).toBe(400);
    const saved = await ok(post('root', '/vendors', { ...base, contactPerson: 'Mani', serviceType: 'Flowers', accountNumber: '1234567890', ifsc: 'sbin0001234', pan: 'abcde1234f', upiId: 'mani@okbank' }));
    expect(saved).toMatchObject({ ifsc: 'SBIN0001234', pan: 'ABCDE1234F', accountNumber: '1234567890' });
    const read = async (who) => (await ok(call(who, 'get', '/vendors'))).find((v) => v.id === saved.id);
    expect(await read('root')).toMatchObject({ accountNumber: '1234567890' });
    const logs = JSON.stringify(await prisma.auditLog.findMany({ where: { recordId: saved.id } }));
    expect(logs).not.toContain('1234567890');
    expect(logs).not.toContain('ABCDE1234F');
  });
});
