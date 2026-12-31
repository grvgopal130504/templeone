import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { seedRbac } from '../seeders/rbac.js';
import { periodsDue } from '../src/services/sandha.service.js';
import { yearFor } from '../src/services/posting.service.js';
import { closePdfBrowser, escapeHtml } from '../src/services/pdf.service.js';
import { formatINR, rupeesInWords } from '../src/utils/words.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tokens = {};
let temple, other, bank, member, funds;

const call = async (who, method, path, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};
const at = (path) => `/temples/${temple.id}${path}`;
const post = (who, path, body) => call(who, 'post', at(path), body ?? {});
const get = (who, path) => call(who, 'get', at(path));
const pay = (extra) => ({ date: DAY, amount: '100', method: 'CASH', idempotencyKey: randomUUID(), ...extra });
const balances = async () => Object.fromEntries((await get('treasurer', '/accounts')).body.data.map((a) => [a.name.split(' ••')[0], a.balance]));
const num = (v) => Number(v ?? 0);

async function signIn(who, email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  expect(res.status, email).toBe(200);
  tokens[who] = res.body.data.accessToken;
}

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p3.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p3.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P3', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'PPP', name: 'Arulmigu Temple', nameTa: 'அருள்மிகு ஆலயம்' })).body.data;
  other = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'QQQ', name: 'Other Temple' })).body.data;
  for (const [who, code] of [['admin', 'TEMPLE_ADMIN'], ['treasurer', 'TREASURER'], ['agent', 'COLLECTION_AGENT'], ['agent2', 'COLLECTION_AGENT'], ['counter', 'COMMITTEE_MEMBER'], ['trustee', 'TRUSTEE'], ['auditor', 'AUDITOR']]) {
    expect((await post('root', '/users', { email: `${who}@p3.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p3.local`);
  }
  bank = (await post('admin', '/bank-accounts', { bankName: 'Indian Bank', accountName: 'Temple', accountNumber: '555566667777', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer' })).body.data;
  member = (await post('admin', '/members', { gender: 'MALE', name: 'Payer One' })).body.data;
  funds = (await get('admin', '/funds')).body.data;
});
afterAll(async () => {
  await closePdfBrowser();
  await rm(env.UPLOAD_DIR, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('calculations', () => {
  it('works out financial years', () => {
    expect(yearFor(4, '2026-03-31').label).toBe('2025-26');
    expect(yearFor(4, '2026-04-01').label).toBe('2026-27');
    expect(yearFor(1, '2026-12-31').label).toBe('2026');
    expect(yearFor(3, '2028-01-15').endDate.toISOString().slice(0, 10)).toBe('2028-02-29');
  });
  it('counts Sandha periods that have fallen due', () => {
    const plan = (kind, startDate, endDate = null) => ({ kind, startDate, endDate });
    expect(periodsDue(plan('MONTHLY', '2026-10-15'), '2026-12-01')).toBe(3);
    expect(periodsDue(plan('MONTHLY', '2026-10-15', '2026-10-31'), '2026-12-01')).toBe(1);
    expect(periodsDue(plan('YEARLY', '2024-06-01'), '2026-05-31')).toBe(2);
    expect(periodsDue(plan('YEARLY', '2024-06-01'), '2026-06-01')).toBe(3);
    expect(periodsDue(plan('FESTIVAL', '2027-01-01'), '2026-12-01')).toBe(0);
  });
  it('writes Indian amounts in figures and words', () => {
    expect(formatINR('12345678.5')).toBe('₹1,23,45,678.50');
    expect(rupeesInWords('123456.50')).toBe('Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only');
    expect(rupeesInWords('10000000')).toBe('Rupees One Crore Only');
    expect(escapeHtml('<img src=x>')).not.toContain('<');
  });
});

describe('receipts and posting', () => {
  it('commits receipt, balanced entry and audit log together', async () => {
    const before = await balances();
    const res = await post('agent', '/sandha', pay({ amount: '250.10', memberId: member.id }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ amount: '250.1', payerName: 'Payer One', status: 'ISSUED' });
    expect(res.body.data.receiptNo).toMatch(/^PPP\/\d{4}-\d{2}\/SDH\/000001$/);
    const lines = await prisma.journalEntryLine.findMany({ where: { entryId: res.body.data.journalEntryId } });
    expect(lines.map((l) => [l.debit.toString(), l.credit.toString()]).sort()).toEqual([['0', '250.1'], ['250.1', '0']]);
    const after = await balances();
    expect(num(after['Cash in Hand']) - num(before['Cash in Hand'])).toBeCloseTo(250.1);
    expect(num(after['Sandha Income']) - num(before['Sandha Income'])).toBeCloseTo(250.1);
    expect(await prisma.auditLog.count({ where: { recordId: res.body.data.id, action: 'receipt.create' } })).toBe(1);
  });

  it('numbers receipts without gaps or repeats under concurrency', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => post('agent2', '/donations', pay({ fundId: funds[0].id, donorName: `D${i}` }))));
    expect(results.map((r) => r.status)).toEqual(Array(10).fill(201));
    const numbers = results.map((r) => r.body.data.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 10 }, (_, i) => numbers[0] + i));
  });

  it('never charges the same request or reference twice', async () => {
    const body = pay({ fundId: funds[0].id, donorName: 'Once', method: 'UPI', reference: 'UPI-1', bankAccountId: bank.id });
    const [a, b] = await Promise.all([post('agent', '/donations', body), post('agent', '/donations', body)]);
    expect(a.body.data.id).toBe(b.body.data.id);
    expect((await post('agent', '/donations', body)).status).toBe(200);
    expect((await post('agent', '/donations', { ...body, amount: '999' })).body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    const reused = await post('agent', '/donations', { ...body, idempotencyKey: randomUUID() });
    expect(reused.body.error.code).toBe('DUPLICATE_REFERENCE');
    expect(await prisma.receipt.count({ where: { reference: 'UPI-1' } })).toBe(1);
    expect((await balances())['Indian Bank']).toBe('100');
  });

  it('rolls everything back when any part fails', async () => {
    const counts = async () => [await prisma.receipt.count(), await prisma.journalEntry.count(), await prisma.templeCounter.aggregate({ _sum: { lastValue: true } })];
    const before = await counts();
    const res = await post('agent', '/donations', pay({ fundId: funds[0].id, donorName: 'X', method: 'UPI', reference: 'UPI-X', bankAccountId: randomUUID() }));
    expect(res.status).toBe(400);
    expect(await counts()).toEqual(before);
  });

  it('rejects bad amounts and future dates', async () => {
    for (const amount of ['0', '-5', '1.001', '1e3', 100]) {
      expect((await post('agent', '/donations', pay({ fundId: funds[0].id, donorName: 'X', amount }))).status, String(amount)).toBe(400);
    }
    expect((await post('agent', '/donations', pay({ fundId: funds[0].id, donorName: 'X', date: '2999-01-01' }))).status).toBe(400);
  });

  it('keeps restricted funds traceable and anonymous donors anonymous', async () => {
    const annadanam = funds.find((f) => f.kind === 'ANNADANAM');
    const res = await post('agent', '/donations', pay({ fundId: annadanam.id, anonymous: true, donorName: 'Secret', donorPhone: '9999999999', memberId: member.id, amount: '500' }));
    expect(res.body.data).toMatchObject({ payerName: 'Anonymous', memberId: null });
    expect(res.body.data.donation.donorPhone).toBeNull();
    expect((await get('treasurer', '/funds')).body.data.find((f) => f.id === annadanam.id).received).toBe('500');
  });

  it('cancels by reversal, once, and only with permission', async () => {
    const receipt = (await post('agent', '/sandha', pay({ amount: '75', payerName: 'Walk in' }))).body.data;
    const before = await balances();
    expect((await post('agent', `/receipts/${receipt.id}/cancel`, { reason: 'x' })).status).toBe(403);
    const both = await Promise.all([1, 2].map(() => post('treasurer', `/receipts/${receipt.id}/cancel`, { reason: 'Entered twice' })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(num(before['Cash in Hand']) - num((await balances())['Cash in Hand'])).toBeCloseTo(75);
    expect((await get('treasurer', `/receipts/${receipt.id}`)).body.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Entered twice' });
    expect(await prisma.journalEntry.count({ where: { reversalOfId: receipt.journalEntryId } })).toBe(1);
  });

  it('lets the database refuse edits, deletes and unbalanced entries', async () => {
    const entry = await prisma.journalEntry.findFirst({ where: { templeId: temple.id }, include: { lines: true } });
    const [line] = entry.lines;
    await expect(prisma.journalEntry.update({ where: { id: entry.id }, data: { narration: 'x' } })).rejects.toThrow(/immutable/);
    await expect(prisma.journalEntryLine.delete({ where: { id: line.id } })).rejects.toThrow(/immutable/);
    const extra = { templeId: temple.id, entryId: entry.id, accountId: line.accountId };
    await expect(prisma.journalEntryLine.createMany({ data: [{ ...extra, debit: 5 }, { ...extra, credit: 5 }] })).rejects.toThrow(/new lines/);
    const receipt = await prisma.receipt.findFirst({ where: { status: 'ISSUED' } });
    await expect(prisma.receipt.update({ where: { id: receipt.id }, data: { amount: 1 } })).rejects.toThrow(/immutable/);
    await expect(prisma.receipt.delete({ where: { id: receipt.id } })).rejects.toThrow(/immutable/);
    await expect(
      prisma.$transaction(async (tx) => {
        const bad = await tx.journalEntry.create({
          data: { templeId: temple.id, financialYearId: entry.financialYearId, entryNo: 99999, date: entry.date, type: 'T', narration: 't', sourceType: 't', sourceId: randomUUID(), createdBy: entry.createdBy, postedBy: entry.createdBy },
        });
        await tx.journalEntryLine.createMany({ data: [{ ...extra, entryId: bad.id, debit: 10 }, { ...extra, entryId: bad.id, credit: 9 }] });
      }),
    ).rejects.toThrow(/not balanced/);
  });

  it('refuses posting into a closed year', async () => {
    const year = await prisma.financialYear.findFirst({ where: { templeId: temple.id } });
    await prisma.financialYear.update({ where: { id: year.id }, data: { status: 'CLOSED' } });
    const res = await post('agent', '/sandha', pay({ payerName: 'Late' }));
    await prisma.financialYear.update({ where: { id: year.id }, data: { status: 'OPEN' } });
    expect(res.body.error.code).toBe('YEAR_CLOSED');
    expect((await call('admin', 'patch', at(''), { fyStartMonth: 1 })).body.error.code).toBe('INVALID_STATE');
  });

  it('shows a collection agent only their own receipts and no books', async () => {
    const mine = (await get('agent', '/receipts?pageSize=100')).body.data;
    const all = (await get('treasurer', '/receipts?pageSize=100')).body.data;
    expect(mine.length).toBeLessThan(all.length);
    const theirs = all.find((r) => !mine.some((m) => m.id === r.id));
    expect((await get('agent', `/receipts/${theirs.id}`)).status).toBe(404);
    expect((await get('agent', '/accounts')).status).toBe(403);
    expect((await get('agent', '/funds')).status).toBe(403);
    expect((await get('agent', '/collectors')).body.data.every((r) => r.collector === 'agent')).toBe(true);
    expect((await get('agent', '/collection-options')).body.data.banks[0].label).toContain('••••');
    expect((await post('auditor', '/sandha', pay({ payerName: 'x' }))).status).toBe(403);
    expect((await call('agent', 'get', `/temples/${other.id}/receipts`)).status).toBe(404);
  });

  it('tracks pending dues and payment history', async () => {
    const start = `${Number(DAY.slice(0, 4)) - 1}${DAY.slice(4, 8)}01`;
    const plan = (await post('treasurer', '/subscriptions', { memberId: member.id, kind: 'MONTHLY', name: 'Monthly', amount: '100', startDate: start })).body.data;
    await post('agent', '/sandha', pay({ subscriptionId: plan.id, amount: '300' }));
    const [due] = (await get('treasurer', '/subscriptions?pendingOnly=true')).body.data;
    expect(due).toMatchObject({ due: '1000', paid: '300', payerName: 'Payer One' });
    const history = (await get('treasurer', `/members/${member.id}/payments`)).body.data;
    expect(history.some((r) => r.sandha?.subscription?.name === 'Monthly')).toBe(true);
  });

  it('produces a PDF receipt with Tamil text', async () => {
    const [receipt] = (await get('treasurer', '/receipts')).body.data;
    const res = await request(app).get(`/api/v1${at(`/receipts/${receipt.id}/pdf`)}`).set('Authorization', `Bearer ${tokens.treasurer}`).buffer(true)
      .parse((r, done) => { const c = []; r.on('data', (x) => c.push(x)); r.on('end', () => done(null, Buffer.concat(c))); });
    expect(res.status).toBe(200);
    expect(res.body.subarray(0, 5).toString()).toBe('%PDF-');
  }, 30_000);
});

describe('hundi', () => {
  let box, session;
  const witnesses = [{ name: 'W One' }, { name: 'W Two' }];
  const opening = (extra) => ({ boxId: box.id, openedAt: new Date().toISOString(), sealFound: 'S1', newSealNumber: 'S2', keyHolders: 'Treasurer, Trustee', witnesses, ...extra });
  const step = (who, name, body) => post(who, `/hundi/collections/${session.id}/${name}`, body);
  const count = (who, lines) => call(who, 'put', at(`/hundi/collections/${session.id}/count`), { lines, exceptions: [{ kind: 'FOREIGN', description: '1 USD note' }] });
  const note = (denomination, quantity) => ({ kind: 'NOTE', denomination, quantity });
  const slip = () => request(app).post(`/api/v1${at(`/hundi/collections/${session.id}/attachments?entity=DEPOSIT_SLIP`)}`)
    .set('Authorization', `Bearer ${tokens.treasurer}`).attach('file', Buffer.from('%PDF-1.4 slip'), 'slip.pdf');

  it('registers a box and opens it with witnesses and seals', async () => {
    box = (await post('admin', '/hundi/boxes', { code: 'h1', location: 'Main hall', sealNumber: 'S1' })).body.data;
    expect((await post('admin', '/hundi/boxes', { code: 'h2', location: 'x', sealNumber: 'S1' })).body.error.code).toBe('SEAL_USED');
    expect((await post('counter', '/hundi/collections', opening({ witnesses: witnesses.slice(0, 1) }))).status).toBe(400);
    expect((await post('counter', '/hundi/collections', opening({ sealFound: 'BROKEN' }))).status).toBe(400);
    expect((await post('counter', '/hundi/collections', opening({ newSealNumber: 'S1' }))).body.error.code).toBe('SEAL_USED');
    const res = await post('counter', '/hundi/collections', opening());
    expect(res.status).toBe(201);
    session = res.body.data;
    expect((await post('counter', '/hundi/collections', opening({ sealFound: 'S2', newSealNumber: 'S3' }))).body.error.code).toBe('SESSION_OPEN');
  });

  it('computes totals on the server and separates the verifier', async () => {
    expect((await count('counter', [note(2000, 1)])).status).toBe(400);
    expect((await step('counter', 'post')).status).toBe(403);
    expect((await count('treasurer', [note(500, 1)])).status).toBe(403);
    const res = await count('admin', [note(500, 3), note(100, 2), { kind: 'COIN', denomination: 5, quantity: 7 }]);
    expect(res.body.data).toMatchObject({ status: 'COUNTED', cashTotal: '1735' });
    expect((await step('admin', 'verify')).body.error.code).toBe('SAME_PERSON');
    expect((await step('counter', 'verify')).status).toBe(403);
  });

  it('keeps a rejected attempt and needs a new count', async () => {
    const rejected = await step('trustee', 'reject', { reason: 'Recount 500s' });
    expect(rejected.body.data).toMatchObject({ status: 'DRAFT', attempt: 2, cashTotal: '0' });
    expect(rejected.body.data.attempts[0]).toMatchObject({ total: '1735', reason: 'Recount 500s' });
    expect((await step('trustee', 'verify')).status).toBe(409);
    await count('counter', [note(500, 2), note(100, 2)]);
    expect((await step('trustee', 'verify')).body.data.status).toBe('VERIFIED');
    expect(await prisma.hundiCountLine.count({ where: { collectionId: session.id, attempt: 1 } })).toBe(3);
  });

  it('posts once to Cash and Hundi Income', async () => {
    const before = await balances();
    const both = await Promise.all([step('treasurer', 'post'), step('treasurer', 'post')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const after = await balances();
    expect(num(after['Hundi Income']) - num(before['Hundi Income'])).toBe(1200);
    expect(num(after['Cash in Hand']) - num(before['Cash in Hand'])).toBe(1200);
    expect((await count('counter', [note(500, 9)])).status).toBe(409);
  });

  it('needs a slip, and a second person to accept a shortage', async () => {
    const body = { bankAccountId: bank.id, amount: '1100', date: DAY, slipNumber: 'SL-1' };
    expect((await step('treasurer', 'deposit', body)).body.error.code).toBe('SLIP_REQUIRED');
    expect((await slip()).status).toBe(201);
    expect((await step('treasurer', 'deposit', body)).status).toBe(400);
    const before = await balances();
    const pending = await step('treasurer', 'deposit', { ...body, differenceReason: 'One note torn' });
    expect(pending.body.data).toMatchObject({ status: 'POSTED', awaitingApproval: true, cashTotal: '1200', difference: '-100' });
    expect(await balances()).toEqual(before);
    expect((await step('treasurer', 'approve-difference')).body.error.code).toBe('SAME_PERSON');
    expect((await step('admin', 'approve-difference')).body.data.status).toBe('DEPOSITED');
    const after = await balances();
    expect(num(before['Cash in Hand']) - num(after['Cash in Hand'])).toBe(1200);
    expect(num(after['Indian Bank']) - num(before['Indian Bank'])).toBe(1100);
    expect(num(after['Hundi Deposit Shortage'])).toBe(100);
  });

  it('reports, then reverses to the books before posting', async () => {
    const report = (await get('auditor', '/hundi/report')).body.data;
    expect(report.total).toBe('1200');
    expect(report.denominations[0]).toMatchObject({ denomination: 500, quantity: 2, amount: '1000' });
    expect(report.differences[0]).toMatchObject({ difference: '-100', approved: true });
    const before = await balances();
    const res = await step('admin', 'reverse', { reason: 'Wrong box' });
    expect(res.body.data).toMatchObject({ status: 'DRAFT', attempt: 3 });
    const after = await balances();
    expect(num(before['Hundi Income']) - num(after['Hundi Income'])).toBe(1200);
    expect(num(after['Indian Bank'])).toBe(num(before['Indian Bank']) - 1100);
    expect(num(after['Hundi Deposit Shortage'])).toBe(0);
  });

  it('does not accept the old slip for a new deposit', async () => {
    await count('counter', [note(100, 1)]);
    await step('trustee', 'verify');
    await step('treasurer', 'post');
    const body = { bankAccountId: bank.id, amount: '100', date: DAY, slipNumber: 'SL-2' };
    expect((await step('treasurer', 'deposit', body)).body.error.code).toBe('SLIP_REQUIRED');
    expect((await slip()).status).toBe(201);
    expect((await step('treasurer', 'deposit', body)).body.data.status).toBe('DEPOSITED');
  });

  it('records digital offerings from the bank separately', async () => {
    const body = { date: DAY, amount: '42', bankAccountId: bank.id, reference: 'QR-9' };
    const row = (await post('treasurer', '/hundi/digital', body)).body.data;
    expect((await post('treasurer', '/hundi/digital', body)).body.error.code).toBe('DUPLICATE_REFERENCE');
    expect((await post('treasurer', `/hundi/digital/${row.id}/reverse`, { reason: 'Typo' })).status).toBe(200);
    expect((await post('treasurer', `/hundi/digital/${row.id}/reverse`, { reason: 'Again' })).status).toBe(409);
    expect((await post('treasurer', '/hundi/digital', body)).status).toBe(201);
  });

  it('produces a counting statement and keeps other temples out', async () => {
    const res = await get('auditor', `/hundi/collections/${session.id}/statement`);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((await call('admin', 'get', `/temples/${other.id}/hundi/collections/${session.id}`)).status).toBe(404);
    expect((await step('auditor', 'cancel', { reason: 'no' })).status).toBe(403);
  }, 30_000);

  it('keeps every posted entry balanced across the ledger', async () => {
    const [{ d, c }] = await prisma.$queryRaw`SELECT SUM(debit) d, SUM(credit) c FROM journal_entry_lines`;
    expect(d.toString()).toBe(c.toString());
  });
});
