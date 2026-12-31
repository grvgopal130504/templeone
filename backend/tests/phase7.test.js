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
let temple, bank, accounts, fund;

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
const id = (name) => accounts.find((a) => a.name.startsWith(name)).id;
const refresh = async () => { accounts = await ok(get('treasurer', '/accounts')); };
const balance = async (name) => { await refresh(); return Number(accounts.find((a) => a.name.startsWith(name)).balance); };
const voucher = (type, lines, date = DAY) => ({ type, date, narration: type, lines });
const approved = async (body) => {
  const v = await ok(post('accountant', '/vouchers', body));
  await ok(post('treasurer', `/vouchers/${v.id}/approve`));
  return v;
};
const report = (key, query = '') => ok(get('auditor', `/reports/${key}${query}`));

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p7.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p7.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P7', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'ACC', name: 'Accounts Temple' })).body.data;
  for (const [who, code] of [['treasurer', 'TREASURER'], ['accountant', 'ACCOUNTANT'], ['trustee', 'TRUSTEE'], ['auditor', 'AUDITOR']]) {
    expect((await post('root', '/users', { email: `${who}@p7.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p7.local`);
  }
  bank = await ok(post('root', '/bank-accounts', { bankName: 'Indian Bank', accountName: 'T', accountNumber: '123123123123', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer' }));
  fund = (await ok(get('treasurer', '/funds')))[0];
  // A bank receipt creates the bank's ledger account.
  await ok(post('treasurer', '/donations', { date: DAY, amount: '1', method: 'UPI', reference: 'U1', bankAccountId: bank.id, fundId: fund.id, anonymous: true, idempotencyKey: randomUUID() }));
  await refresh();
});
afterAll(() => prisma.$disconnect());

describe('vouchers', () => {
  it('enters opening balances once, balanced by the General Fund', async () => {
    await approved(voucher('OPENING', [{ accountId: id('Cash in Hand'), debit: '10000' }, { accountId: id('Indian Bank'), debit: '50000' }]));
    expect(await balance('General Fund')).toBe(60000);
    expect((await post('accountant', '/vouchers', voucher('OPENING', [{ accountId: id('Cash in Hand'), debit: '1' }]))).body.error.code).toBe('CONFLICT');
  });

  it('needs a second person and keeps each type to its purpose', async () => {
    const rent = await ok(post('treasurer', '/accounts', { code: '4300', name: 'Rent Income', type: 'INCOME' }));
    await refresh();
    const receipt = await ok(post('treasurer', '/vouchers', voucher('RECEIPT', [{ accountId: id('Cash in Hand'), debit: '2000' }, { accountId: rent.id, credit: '2000' }])));
    expect((await post('treasurer', `/vouchers/${receipt.id}/approve`)).body.error.code).toBe('SAME_PERSON');
    await ok(post('trustee', `/vouchers/${receipt.id}/approve`));
    const bad = [
      voucher('CONTRA', [{ accountId: id('Cash in Hand'), debit: '5' }, { accountId: rent.id, credit: '5' }]),
      voucher('JOURNAL', [{ accountId: id('Cash in Hand'), debit: '5' }, { accountId: rent.id, credit: '5' }]),
      voucher('RECEIPT', [{ accountId: id('Cash in Hand'), debit: '5' }, { accountId: rent.id, credit: '4' }]),
    ];
    for (const body of bad) expect((await post('accountant', '/vouchers', body)).status).toBe(400);
    const contra = await approved(voucher('CONTRA', [{ accountId: id('Indian Bank'), debit: '3000' }, { accountId: id('Cash in Hand'), credit: '3000' }]));
    expect(await balance('Cash in Hand')).toBe(9000);
    await ok(post('trustee', `/vouchers/${contra.id}/reverse`, { reason: 'wrong bank' }));
    expect(await balance('Cash in Hand')).toBe(12000);
    await expect(prisma.voucher.update({ where: { id: contra.id }, data: { narration: 'x' } })).rejects.toThrow();
  });
});

describe('books and reconciliation', () => {
  it('balances the trial balance and balance sheet', async () => {
    const tb = await report('trial-balance');
    expect(tb.totals.debit).toBe(tb.totals.credit);
    const ie = await report('income-expenditure');
    expect(ie.totals.amount).toBe('2001');
    const sheet = await report('balance-sheet');
    const line = (name) => sheet.rows.find((r) => r.account === name).amount;
    expect(line('Total assets')).toBe(line('Total liabilities and funds'));
    const cash = await report('cash-book');
    expect(cash.totals.balance).toBe('12000');
    expect((await report('bank-book', `?bankAccountId=${bank.id}`)).totals.balance).toBe('50001');
    expect((await get('auditor', '/reports/general-ledger')).status).toBe(400);
  });

  it('reconciles only when the statement agrees', async () => {
    let r = await ok(get('accountant', `/reconciliation?bankAccountId=${bank.id}`));
    const save = (statementBalance) => post('accountant', '/reconciliation', { bankAccountId: bank.id, date: DAY, statementBalance });
    expect((await save('50001')).body.error.code).toBe('NOT_RECONCILED');
    for (const l of r.lines) await ok(call('accountant', 'put', at(`/reconciliation/lines/${l.id}`), { clearedOn: l.credit === '0' && l.debit !== '1' ? DAY : null }));
    r = await ok(get('accountant', `/reconciliation?bankAccountId=${bank.id}`));
    expect((await save(r.expected)).status).toBe(201);
    expect((await post('accountant', '/cash-counts', { date: DAY, counted: '11990' })).status).toBe(400);
    expect((await ok(post('accountant', '/cash-counts', { date: DAY, counted: '11990', note: 'short' }))).bookBalance).toBe('12000');
  });
});

describe('year closing', () => {
  it('moves the surplus to the General Fund and locks the year', async () => {
    const old = await ok(post('accountant', '/vouchers', voucher('RECEIPT', [{ accountId: id('Cash in Hand'), debit: '700' }, { accountId: id('Sandha Income') ?? '', credit: '700' }], '2020-05-01')));
    await ok(post('treasurer', `/vouchers/${old.id}/approve`));
    const years = await ok(get('trustee', '/financial-years'));
    const closing = years.find((y) => y.label === '2020-21');
    const current = years.find((y) => y.label !== '2020-21');
    expect((await post('trustee', `/financial-years/${current.id}/close`)).status).toBe(409);
    expect((await post('accountant', `/financial-years/${closing.id}/close`)).status).toBe(403);
    const before = await balance('General Fund');
    expect((await ok(post('trustee', `/financial-years/${closing.id}/close`))).surplus).toBe('700');
    expect(await balance('General Fund')).toBe(before + 700);
    expect((await report('income-expenditure', '?from=2020-04-01&to=2021-03-31')).totals.amount).toBe('700');
    const late = await ok(post('accountant', '/vouchers', voucher('RECEIPT', [{ accountId: id('Cash in Hand'), debit: '1' }, { accountId: id('Sandha Income'), credit: '1' }], '2020-06-01')));
    expect((await post('treasurer', `/vouchers/${late.id}/approve`)).body.error.code).toBe('YEAR_CLOSED');
  });
});

describe('account details', () => {
  it('describes accounts and switches off only unused ones the temple added', async () => {
    const account = await ok(post('treasurer', '/accounts', { code: '5999', name: 'Old head', type: 'EXPENSE', description: 'No longer used' }));
    const patch = (id, body) => call('treasurer', 'patch', at(`/accounts/${id}`), body);
    const list = async () => ok(get('treasurer', '/accounts'));
    const system = (await list()).find((a) => a.isSystem);
    expect((await patch(system.id, { name: system.name, isActive: false })).status).toBe(409);
    await ok(patch(account.id, { name: 'Old head', isActive: false }));
    expect((await list()).find((a) => a.id === account.id)).toMatchObject({ description: 'No longer used', isActive: false, isSystem: false });
    const cash = (await list()).find((a) => a.code === system.code);
    const refused = await post('treasurer', '/vouchers', { type: 'JOURNAL', date: DAY, narration: 'x', lines: [{ accountId: account.id, debit: '10' }, { accountId: cash.id, credit: '10' }] });
    expect(refused.body.error?.details?.[0]?.message ?? JSON.stringify(refused.body)).toMatch(/inactive/);
    await ok(patch(account.id, { name: 'Old head', isActive: true }));
  });
});

describe('voucher details', () => {
  it('keeps the party and reference, names who acted and freezes them once posted', async () => {
    const lines = [{ accountId: id('Indian Bank'), debit: '10' }, { accountId: id('Cash in Hand'), credit: '10' }];
    const v = await approved({ ...voucher('CONTRA', lines), partyName: 'Cashier', referenceNo: 'SLIP-7', referenceDate: DAY });
    const row = (await ok(get('accountant', '/vouchers'))).find((x) => x.id === v.id);
    expect(row).toMatchObject({ partyName: 'Cashier', referenceNo: 'SLIP-7', referenceDate: DAY });
    expect(row.enteredBy).toBeTruthy();
    expect(row.approvedByName).toBeTruthy();
    await expect(prisma.voucher.update({ where: { id: v.id }, data: { referenceNo: 'x' } })).rejects.toThrow();
  });
});

describe('reconciliation details', () => {
  it('shows each entry reference and keeps who matched the statement and what was open', async () => {
    const v = await approved({ ...voucher('CONTRA', [{ accountId: id('Indian Bank'), debit: '25' }, { accountId: id('Cash in Hand'), credit: '25' }]), referenceNo: 'SLIP-25' });
    const at7 = `/reconciliation?bankAccountId=${bank.id}`;
    let r = await ok(get('accountant', at7));
    expect(r.lines.find((l) => l.narration.startsWith(v.voucherNo)).reference).toBe('SLIP-25');
    await ok(post('accountant', '/reconciliation', { bankAccountId: bank.id, date: DAY, statementBalance: Number(r.expected).toFixed(2), statementRef: 'P-4', remarks: 'ok' }));
    const [saved] = (await ok(get('accountant', at7))).history.filter((h) => h.statementRef === 'P-4');
    expect(saved).toMatchObject({ remarks: 'ok', notCredited: r.notCredited, notPresented: r.notPresented });
    expect(saved.reconciledBy).toBeTruthy();
  });
});
