import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { seedRbac } from '../seeders/rbac.js';
import { closePdfBrowser } from '../src/services/pdf.service.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tokens = {};
let temple, other, bank, vendor, pooja, repairs;

const call = async (who, method, path, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};
const at = (path) => `/temples/${temple.id}${path}`;
const post = (who, path, body) => call(who, 'post', at(path), body ?? {});
const get = (who, path) => call(who, 'get', at(path));
const balance = async (name) => Number((await get('treasurer', '/accounts')).body.data.find((a) => a.name.startsWith(name))?.balance ?? 0);
const bill = (extra) => ({ date: DAY, categoryId: pooja.id, payeeName: 'Flower seller', description: 'Flowers', amount: '1000', ...extra });
const pay = (extra) => ({ date: DAY, amount: '400', method: 'CASH', idempotencyKey: randomUUID(), ...extra });

/** Entered by the accountant, submitted and approved by the treasurer. */
async function approved(extra) {
  const e = (await post('accountant', '/expenses', bill(extra))).body.data;
  expect((await post('accountant', `/expenses/${e.id}/submit`)).status).toBe(200);
  expect((await post('treasurer', `/expenses/${e.id}/approve`)).status).toBe(200);
  return e;
}

async function signIn(who, email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  expect(res.status, email).toBe(200);
  tokens[who] = res.body.data.accessToken;
}

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p4.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p4.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P4', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'EEE', name: 'Expense Temple', nameTa: 'செலவு ஆலயம்' })).body.data;
  other = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'FFF', name: 'Other Temple' })).body.data;
  for (const [who, code] of [['admin', 'TEMPLE_ADMIN'], ['treasurer', 'TREASURER'], ['accountant', 'ACCOUNTANT'], ['trustee', 'TRUSTEE'], ['committee', 'COMMITTEE_MEMBER'], ['auditor', 'AUDITOR'], ['agent', 'COLLECTION_AGENT']]) {
    expect((await post('root', '/users', { email: `${who}@p4.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p4.local`);
  }
  bank = (await post('admin', '/bank-accounts', { bankName: 'Indian Bank', accountName: 'Temple', accountNumber: '111122223333', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer' })).body.data;
  vendor = (await post('accountant', '/vendors', { name: 'Murugan Electricals' })).body.data;
  const categories = (await get('accountant', '/expense-categories')).body.data;
  pooja = categories.find((c) => c.name === 'Pooja');
  repairs = categories.find((c) => c.name === 'Maintenance');
});
afterAll(async () => {
  await closePdfBrowser();
  await rm(env.UPLOAD_DIR, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('approval', () => {
  it('posts nothing until a second person approves', async () => {
    const e = (await post('treasurer', '/expenses', bill({ amount: '750.50' }))).body.data;
    expect(e).toMatchObject({ status: 'DRAFT', refNo: expect.stringMatching(/^EEE-E-/) });
    expect((await post('trustee', `/expenses/${e.id}/approve`)).body.error.code).toBe('INVALID_STATE');
    await post('treasurer', `/expenses/${e.id}/submit`);
    expect(await balance('Expenses Payable')).toBe(0);
    expect((await post('treasurer', `/expenses/${e.id}/approve`)).body.error.code).toBe('SAME_PERSON');
    expect((await get('treasurer', `/expenses/${e.id}`)).body.data.ownWork).toBe(true);
    expect((await post('accountant', `/expenses/${e.id}/approve`)).status).toBe(403);
    expect((await post('trustee', `/expenses/${e.id}/approve`, { comment: 'ok' })).body.data.status).toBe('APPROVED');
    expect(await balance('Expenses Payable')).toBe(750.5);
    expect(await balance('Pooja')).toBe(750.5);
    const detail = (await get('auditor', `/expenses/${e.id}`)).body.data;
    expect(detail.approvals.map((a) => a.action)).toEqual(['SUBMIT', 'APPROVE']);
    expect((await call('treasurer', 'patch', at(`/expenses/${e.id}`), bill())).body.error.code).toBe('INVALID_STATE');
  });

  it('does not let someone approve their own edit, and the database agrees', async () => {
    const e = (await post('accountant', '/expenses', bill())).body.data;
    await call('treasurer', 'patch', at(`/expenses/${e.id}`), bill({ amount: '9000' }));
    await post('accountant', `/expenses/${e.id}/submit`);
    expect((await post('treasurer', `/expenses/${e.id}/approve`)).body.error.code).toBe('SAME_PERSON');
    const user = await prisma.user.findUnique({ where: { email: 'accountant@p4.local' } });
    await expect(prisma.expense.update({ where: { id: e.id }, data: { approvedBy: user.id } })).rejects.toThrow();
  });

  it('sends a rejected expense back to be corrected', async () => {
    const e = (await post('committee', '/expenses', bill())).body.data;
    await post('committee', `/expenses/${e.id}/submit`);
    expect((await post('trustee', `/expenses/${e.id}/reject`, {})).status).toBe(400);
    expect((await post('trustee', `/expenses/${e.id}/reject`, { reason: 'No bill' })).body.data.status).toBe('REJECTED');
    expect((await call('committee', 'patch', at(`/expenses/${e.id}`), bill({ amount: '900' }))).body.data.status).toBe('DRAFT');
    expect((await post('committee', `/expenses/${e.id}/cancel`, { reason: 'Not needed' })).body.data.status).toBe('CANCELLED');
  });

  it('records the same vendor bill only once', async () => {
    const first = await post('accountant', '/expenses', bill({ vendorId: vendor.id, billNumber: 'INV-1' }));
    expect(first.body.data.payeeName).toBe('Murugan Electricals');
    expect((await post('accountant', '/expenses', bill({ vendorId: vendor.id, billNumber: 'inv-1' }))).body.error.code).toBe('DUPLICATE_BILL');
  });

  it('reverses the books when an approved expense is cancelled', async () => {
    const before = await balance('Expenses Payable');
    const e = await approved({ categoryId: repairs.id });
    expect((await post('accountant', `/expenses/${e.id}/cancel`, { reason: 'Wrong' })).status).toBe(403);
    expect((await post('trustee', `/expenses/${e.id}/cancel`, { reason: 'Wrong' })).body.data.status).toBe('CANCELLED');
    expect(await balance('Expenses Payable')).toBe(before);
    expect(await balance('Maintenance')).toBe(0);
  });
});

describe('payments', () => {
  it('pays in parts and never more than is owed', async () => {
    const e = await approved();
    const cash = await balance('Cash in Hand');
    const first = pay();
    const paid = await post('accountant', `/expenses/${e.id}/payments`, first);
    expect(paid.status).toBe(201);
    expect(paid.body.data.voucherNo).toMatch(/^EEE\/\d{4}-\d{2}\/PAY\/\d{6}$/);
    const again = await post('accountant', `/expenses/${e.id}/payments`, first);
    expect([again.status, again.body.data.id]).toEqual([200, paid.body.data.id]);
    expect((await post('accountant', `/expenses/${e.id}/payments`, { ...first, amount: '5' })).body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await post('accountant', `/expenses/${e.id}/payments`, pay({ amount: '600.01' }))).body.error.code).toBe('OVERPAYMENT');
    expect((await post('accountant', `/expenses/${e.id}/payments`, pay({ method: 'CHEQUE' }))).status).toBe(400);
    const rest = pay({ amount: '600', method: 'CHEQUE', reference: 'CHQ-7', bankAccountId: bank.id });
    expect((await post('accountant', `/expenses/${e.id}/payments`, rest)).status).toBe(201);
    expect((await get('accountant', `/expenses/${e.id}`)).body.data).toMatchObject({ status: 'PAID', balance: '0' });
    expect(await balance('Cash in Hand')).toBe(cash - 400);
    expect(await balance('Indian Bank')).toBe(-600);
    expect((await post('accountant', `/expenses/${e.id}/payments`, pay({ amount: '1' }))).body.error.code).toBe('INVALID_STATE');
  });

  it('does not let the approver pay, and the database agrees', async () => {
    const e = await approved();
    expect((await post('treasurer', `/expenses/${e.id}/payments`, pay())).body.error.code).toBe('SAME_PERSON');
    expect((await get('treasurer', `/expenses/${e.id}`)).body.data.approvedByMe).toBe(true);
    const user = await prisma.user.findUnique({ where: { email: 'treasurer@p4.local' } });
    await expect(prisma.payment.create({
      data: {
        templeId: temple.id, expenseId: e.id, voucherNo: 'X-1', date: new Date(DAY), amount: '1', method: 'CASH',
        paidBy: user.id, journalEntryId: randomUUID(), idempotencyKey: randomUUID(),
      },
    })).rejects.toThrow(/cannot pay/);
    expect((await post('accountant', `/expenses/${e.id}/payments`, pay())).status).toBe(201);
  });

  it('cannot overpay even when two payments arrive together', async () => {
    const e = await approved();
    const results = await Promise.all([1, 2, 3].map(() => post('accountant', `/expenses/${e.id}/payments`, pay({ amount: '600' }))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await get('accountant', `/expenses/${e.id}`)).body.data.balance).toBe('400');
  });

  it('corrects a payment by reversal only', async () => {
    const e = await approved();
    const p = (await post('accountant', `/expenses/${e.id}/payments`, pay({ amount: '1000' }))).body.data;
    const cash = await balance('Cash in Hand');
    expect((await post('trustee', `/expenses/${e.id}/cancel`, { reason: 'x' })).body.error.code).toBe('INVALID_STATE');
    expect((await post('accountant', `/payments/${p.id}/reverse`, { reason: 'x' })).status).toBe(403);
    expect((await post('trustee', `/payments/${p.id}/reverse`, { reason: 'Cheque bounced' })).body.data.status).toBe('REVERSED');
    expect(await balance('Cash in Hand')).toBe(cash + 1000);
    expect((await get('trustee', `/expenses/${e.id}`)).body.data).toMatchObject({ status: 'APPROVED', balance: '1000' });
    await expect(prisma.payment.delete({ where: { id: p.id } })).rejects.toThrow();
    await expect(prisma.expense.update({ where: { id: e.id }, data: { amount: 1 } })).rejects.toThrow();
  });

  it('refuses a closed financial year', async () => {
    const e = (await post('accountant', '/expenses', bill({ date: '2020-05-01' }))).body.data;
    await post('accountant', `/expenses/${e.id}/submit`);
    await prisma.financialYear.create({ data: { templeId: temple.id, label: '2020-21', startDate: new Date('2020-04-01'), endDate: new Date('2021-03-31'), status: 'CLOSED' } });
    expect((await post('trustee', `/expenses/${e.id}/approve`)).body.error.code).toBe('YEAR_CLOSED');
    expect((await get('trustee', `/expenses/${e.id}`)).body.data.status).toBe('SUBMITTED');
  });

  it('keeps bills and prints a voucher', async () => {
    const e = await approved();
    const up = await request(app).post(`/api/v1${at(`/expenses/${e.id}/attachments`)}`)
      .set('Authorization', `Bearer ${tokens.accountant}`).attach('file', Buffer.from('%PDF-1.4 bill'), 'bill.pdf');
    expect(up.status).toBe(201);
    expect((await get('auditor', `/attachments/${up.body.data.id}`)).status).toBe(200);
    expect((await get('agent', `/attachments/${up.body.data.id}`)).status).toBe(403);
    const p = (await post('accountant', `/expenses/${e.id}/payments`, pay())).body.data;
    const pdf = await request(app).get(`/api/v1${at(`/payments/${p.id}/voucher`)}`).set('Authorization', `Bearer ${tokens.auditor}`).buffer();
    expect(pdf.status).toBe(200);
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
  }, 30_000);
});

describe('budgets', () => {
  it('needs a second person, and shows budget against actual from the ledger', async () => {
    const lines = [{ categoryId: pooja.id, amount: '50000' }, { categoryId: repairs.id, amount: '20000' }];
    const saved = await call('treasurer', 'put', at('/budgets'), { date: DAY, lines });
    expect(saved.body.data.status).toBe('DRAFT');
    expect((await post('treasurer', `/budgets/${saved.body.data.id}/approve`)).body.error.code).toBe('SAME_PERSON');
    expect((await post('trustee', `/budgets/${saved.body.data.id}/approve`)).body.data.status).toBe('APPROVED');
    const view = (await get('committee', '/budgets')).body.data;
    const line = view.lines.find((l) => l.categoryId === pooja.id);
    expect(Number(line.actual)).toBe(await balance('Pooja'));
    expect(Number(line.remaining)).toBe(50000 - Number(line.actual));
    expect(Number(line.pending)).toBeGreaterThan(0);
    const e = await approved();
    expect(Number((await get('trustee', `/expenses/${e.id}`)).body.data.budget.budgeted)).toBe(50000);
    // Changing figures withdraws the approval.
    expect((await call('accountant', 'put', at('/budgets'), { date: DAY, lines })).body.data.status).toBe('DRAFT');
  });

  it('records notes and the resolution that approved the budget, and clears it on change', async () => {
    const lines = [{ categoryId: pooja.id, amount: '60000', note: 'Extra festival days' }];
    const saved = (await call('treasurer', 'put', at('/budgets'), { date: DAY, lines, remarks: 'Revised' })).body.data;
    const read = async () => (await get('committee', '/budgets')).body.data;
    expect((await post('trustee', `/budgets/${saved.id}/approve`, { resolutionDate: '2999-01-01' })).status).toBe(400);
    expect((await post('trustee', `/budgets/${saved.id}/approve`, { resolutionNumber: 'RES-7', resolutionDate: DAY })).status).toBe(200);
    let view = await read();
    expect(view.budget).toMatchObject({ remarks: 'Revised', resolutionNumber: 'RES-7', resolutionDate: DAY });
    expect(view.lines.find((l) => l.categoryId === pooja.id)).toMatchObject({ note: 'Extra festival days', lastYear: '0' });
    await call('treasurer', 'put', at('/budgets'), { date: DAY, lines });
    view = await read();
    expect(view.budget).toMatchObject({ remarks: null, resolutionNumber: null, resolutionDate: null });
  });
});

describe('permissions and isolation', () => {
  it('keeps auditors read-only and agents out', async () => {
    expect((await get('auditor', '/expenses')).status).toBe(200);
    expect((await post('auditor', '/expenses', bill())).status).toBe(403);
    expect((await get('agent', '/expenses')).status).toBe(403);
    expect((await post('committee', '/vendors', { name: 'X' })).status).toBe(403);
  });

  it('never reaches another temple', async () => {
    const e = (await post('accountant', '/expenses', bill())).body.data;
    expect((await call('accountant', 'get', `/temples/${other.id}/expenses`)).status).toBe(404);
    expect((await call('root', 'get', `/temples/${other.id}/expenses/${e.id}`)).status).toBe(404);
    expect((await call('root', 'post', `/temples/${other.id}/expenses`, bill({ payeeName: 'a', vendorId: vendor.id }))).status).toBe(400);
  });
});
