import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { seedRbac } from '../seeders/rbac.js';
import { auctionFigures, shares } from '../src/services/chit.calc.js';
import { closePdfBrowser } from '../src/services/pdf.service.js';
import { Decimal, sum } from '../src/utils/money.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tokens = {};
let temple, chitBank, templeBank;
const members = [];

const call = async (who, method, path, body) => {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
};
const at = (path) => `/temples/${temple.id}${path}`;
const post = (who, path, body) => call(who, 'post', at(path), body ?? {});
const get = (who, path) => call(who, 'get', at(path));
const book = async (path) => Object.fromEntries((await get('treasurer', path)).body.data.map((a) => [a.name, Number(a.balance)]));
const cash = (extra) => ({ date: DAY, method: 'CASH', ...extra });
const ok = async (promise) => {
  const res = await promise;
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
  return res.body.data;
};

async function signIn(who, email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  expect(res.status, email).toBe(200);
  tokens[who] = res.body.data.accessToken;
}

/** A started group of three tickets, chit value 30,000. */
async function group(dividendMethod) {
  const scheme = await ok(post('treasurer', '/chit/schemes', {
    name: `S-${dividendMethod}-${randomUUID().slice(0, 4)}`, chitValue: '30000', tickets: 3, commissionPercent: '5', maxDiscountPercent: '30', dividendMethod, roundingUnit: '1',
  }));
  const g = await ok(post('treasurer', '/chit/groups', { schemeId: scheme.id, code: randomUUID().slice(0, 8), name: dividendMethod, startDate: DAY }));
  for (const m of members) await ok(post('treasurer', `/chit/groups/${g.id}/tickets`, { memberId: m.id }));
  await ok(post('treasurer', `/chit/groups/${g.id}/activate`));
  return g.id;
}
const view = async (id) => ok(get('treasurer', `/chit/groups/${id}`));
const open = async (id) => ok(post('treasurer', `/chit/groups/${id}/auctions`, { date: DAY }));
const collectAll = async (id) => {
  for (const t of (await view(id)).members) {
    if (Number(t.outstanding)) await ok(post('accountant', `/chit/tickets/${t.id}/payments`, cash({ amount: t.outstanding, idempotencyKey: randomUUID() })));
  }
};

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({ data: { email: 'root@p5.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } } });
  await signIn('root', 'root@p5.local');
  const org = (await call('root', 'post', '/organisations', { name: 'Org P5', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  temple = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: 'CCC', name: 'Chit Temple' })).body.data;
  for (const [who, code] of [['treasurer', 'TREASURER'], ['accountant', 'ACCOUNTANT'], ['trustee', 'TRUSTEE'], ['auditor', 'AUDITOR'], ['agent', 'COLLECTION_AGENT']]) {
    expect((await post('root', '/users', { email: `${who}@p5.local`, role: code, fullName: who, password: PASSWORD })).status).toBe(201);
    await signIn(who, `${who}@p5.local`);
  }
  const bank = (extra) => ({ bankName: 'Indian Bank', accountName: 'T', accountNumber: '123456789012', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer', ...extra });
  chitBank = await ok(post('root', '/bank-accounts', bank({ isChit: true, accountNumber: '999999999999' })));
  templeBank = await ok(post('root', '/bank-accounts', bank()));
  for (const name of ['Anbu', 'Bala', 'Chitra']) members.push(await ok(post('root', '/members', { gender: 'MALE', name })));
});
afterAll(async () => {
  await closePdfBrowser();
  await prisma.$disconnect();
});

describe('calculations', () => {
  it('shares a pool exactly, giving remainders to the lowest tickets', () => {
    expect(shares('1000', 3, '1').map(String)).toEqual(['334', '333', '333']);
    expect(shares('1000.50', 4, '10').map(String)).toEqual(['250.5', '250', '250', '250']);
    for (const [pool, n, unit] of [['7777.77', 7, '1'], ['0.05', 3, '0.01'], ['0', 5, '10']]) {
      expect(sum(shares(pool, n, unit)).equals(new Decimal(pool))).toBe(true);
    }
  });

  it('splits an auction into prize, commission and dividends', () => {
    const f = auctionFigures({ chitValue: '30000', tickets: 3, commissionPercent: '5', roundingUnit: '1' }, '6000');
    expect([f.prize, f.commission, ...f.shares].map(String)).toEqual(['24000', '1500', '1500', '1500', '1500']);
  });
});

describe('a whole chit', () => {
  it.each(['CURRENT', 'NEXT', 'ACCUMULATE'])('balances to nothing with the %s dividend method', async (method) => {
    const before = await book('/chit/accounts');
    const id = await group(method);
    const [a, b] = (await view(id)).members;
    for (const month of [1, 2, 3]) {
      const auction = await open(id);
      if (month < 3) {
        const ticket = month === 1 ? a : b;
        await ok(post('treasurer', `/chit/auctions/${auction.id}/bids`, { ticketId: ticket.id, discount: '6000' }));
      }
      const result = await ok(post('treasurer', `/chit/auctions/${auction.id}/close`));
      expect(result.method).toBe(month < 3 ? 'BID' : 'LAST');
      await collectAll(id);
      // The person who closed the auction cannot pay the prize.
      expect((await post('treasurer', `/chit/auctions/${auction.id}/payout`, cash())).body.error.code).toBe('SAME_PERSON');
      await ok(post('accountant', `/chit/auctions/${auction.id}/payout`, cash({ guarantor: 'Selvam' })));
    }
    const running = await view(id);
    expect(running.auctions.map((x) => Number(x.prize))).toEqual([24000, 24000, 28500]);
    const settled = await ok(post('accountant', `/chit/groups/${id}/settle`, cash()));
    expect(Number(settled.settled)).toBe({ CURRENT: 0, NEXT: 0, ACCUMULATE: 9000 }[method]);
    expect((await view(id)).status).toBe('COMPLETED');

    const after = await book('/chit/accounts');
    // Everything collected went to prizes, commission or back to members: only commission stays.
    expect(after['Chit Member Funds']).toBe(before['Chit Member Funds'] ?? 0);
    expect(after['Chit Prize Payable']).toBe(before['Chit Prize Payable'] ?? 0);
    expect(after['Chit Cash'] - (before['Chit Cash'] ?? 0)).toBe(after['Chit Commission'] - (before['Chit Commission'] ?? 0));
  }, 60_000);
});

describe('rules', () => {
  it('refuses bad bids, early prizes, overpayment and repeats', async () => {
    const id = await group('CURRENT');
    const [a, b] = (await view(id)).members;
    const auction = await open(id);
    const bid = (ticket, discount) => post('treasurer', `/chit/auctions/${auction.id}/bids`, { ticketId: ticket.id, discount });
    expect((await bid(a, '1000')).status).toBe(400);
    expect((await bid(a, '9000.01')).status).toBe(400);
    await ok(bid(a, '6000'));
    await ok(bid(b, '6000'));
    expect((await post('treasurer', `/chit/auctions/${auction.id}/close`)).body.error.code).toBe('TIE');
    expect((await ok(post('treasurer', `/chit/auctions/${auction.id}/close`, { ticketId: b.id }))).winnerId).toBe(b.id);
    expect((await post('accountant', `/chit/auctions/${auction.id}/payout`, cash())).body.error.code).toBe('DUES_PENDING');

    const pay = cash({ amount: '4000', idempotencyKey: randomUUID() });
    const first = await ok(post('accountant', `/chit/tickets/${a.id}/payments`, pay));
    expect((await post('accountant', `/chit/tickets/${a.id}/payments`, pay)).body.data.id).toBe(first.id);
    expect((await post('accountant', `/chit/tickets/${a.id}/payments`, { ...pay, idempotencyKey: randomUUID(), amount: '4500.01' })).body.error.code).toBe('OVERPAYMENT');
    expect((await post('treasurer', `/chit/auctions/${auction.id}/reverse`, { reason: 'x' })).status).toBe(409);
    await ok(post('treasurer', `/chit/payments/${first.id}/reverse`, { reason: 'wrong ticket' }));
    await ok(post('treasurer', `/chit/auctions/${auction.id}/reverse`, { reason: 'held in error' }));
    expect((await view(id)).members.every((t) => t.due === '0')).toBe(true);
  }, 60_000);

  it('keeps chit money apart from temple money', async () => {
    const id = await group('CURRENT');
    const [a] = (await view(id)).members;
    const auction = await open(id);
    await ok(post('treasurer', `/chit/auctions/${auction.id}/close`));
    const pay = { date: DAY, amount: '100', method: 'UPI', reference: 'CH-1', idempotencyKey: randomUUID() };
    expect((await post('accountant', `/chit/tickets/${a.id}/payments`, { ...pay, bankAccountId: templeBank.id })).status).toBe(400);
    const paid = await ok(post('accountant', `/chit/tickets/${a.id}/payments`, { ...pay, bankAccountId: chitBank.id }));
    // Temple funds cannot be received into a chit account either.
    expect((await post('accountant', '/donations', { date: DAY, amount: '10', method: 'UPI', reference: 'T-1', bankAccountId: chitBank.id, anonymous: true, fundId: (await ok(get('treasurer', '/funds')))[0].id, idempotencyKey: randomUUID() })).status).toBe(400);
    const temple_ = await book('/accounts');
    expect(Object.keys(temple_).some((n) => n.startsWith('Chit'))).toBe(false);
    expect((await ok(get('treasurer', '/journal'))).every((e) => !e.type.startsWith('CHIT'))).toBe(true);

    const [templeCash, chitEntry] = await Promise.all([
      prisma.account.findFirst({ where: { templeId: temple.id, systemKey: 'CASH' } }),
      prisma.journalEntry.findFirst({ where: { templeId: temple.id, book: 'CHIT' } }),
    ]);
    if (templeCash) {
      await expect(prisma.journalEntryLine.create({ data: { templeId: temple.id, entryId: chitEntry.id, accountId: templeCash.id, debit: 1 } })).rejects.toThrow();
    }
    const pdf = await request(app).get(`/api/v1${at(`/chit/payments/${paid.id}/receipt`)}`).set('Authorization', `Bearer ${tokens.auditor}`).buffer();
    expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');
  }, 60_000);

  it('keeps auditors read-only and agents out', async () => {
    expect((await get('auditor', '/chit/groups')).status).toBe(200);
    expect((await post('auditor', '/chit/schemes', {})).status).toBe(403);
    expect((await get('agent', '/chit/groups')).status).toBe(403);
  });
});

describe('group details and nominees', () => {
  it('keeps registration details and a nominee without changing the money rules', async () => {
    const scheme = await ok(post('treasurer', '/chit/schemes', { name: 'Details', chitValue: '30000', tickets: 3, commissionPercent: '5', maxDiscountPercent: '30', dividendMethod: 'CURRENT', roundingUnit: '1' }));
    const g = await ok(post('treasurer', '/chit/groups', { schemeId: scheme.id, code: 'DTL', name: 'Details', startDate: DAY, foremanName: 'Mani', auctionDay: '5' }));
    const patch = (path, body) => call('treasurer', 'patch', at(path), body);
    expect((await patch(`/chit/groups/${g.id}`, { auctionDay: '31' })).status).toBe(400);
    expect((await patch(`/chit/groups/${g.id}`, { chitValue: '1' })).status).toBe(400);
    await ok(patch(`/chit/groups/${g.id}`, { registrationNumber: 'R-1', registrationDate: DAY, auctionDay: '' }));
    const member = await prisma.member.findFirst({ where: { templeId: temple.id, status: 'ACTIVE' } });
    const ticket = await ok(post('treasurer', `/chit/groups/${g.id}/tickets`, { memberId: member.id }));
    expect((await patch(`/chit/tickets/${ticket.id}`, { nomineePhone: 'x' })).status).toBe(400);
    await ok(patch(`/chit/tickets/${ticket.id}`, { nomineeName: 'Lakshmi', nomineeRelation: 'Spouse' }));
    expect((await call('auditor', 'patch', at(`/chit/tickets/${ticket.id}`), { nomineeName: 'X' })).status).toBe(403);
    const view = await ok(get('treasurer', `/chit/groups/${g.id}`));
    expect(view).toMatchObject({ foremanName: 'Mani', auctionDay: null, registrationNumber: 'R-1', registrationDate: DAY, chitValue: '30000' });
    expect(view.members[0]).toMatchObject({ nomineeName: 'Lakshmi', nomineeRelation: 'Spouse', nomineePhone: null });
  });
});
