import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rm } from 'node:fs/promises';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { seedRbac } from '../seeders/rbac.js';
import { MATRIX } from '../src/constants/permissions.js';

const app = createApp();
const PASSWORD = 'Correct-Horse-42';
const tokens = {};
let orgA, orgB, templeA, templeB;

async function call(who, method, path, body) {
  const req = request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`);
  return body ? req.send(body) : req;
}
async function signIn(who, email, password = PASSWORD) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status, email).toBe(200);
  tokens[who] = res.body.data.accessToken;
}
const at = (temple, path = '') => `/temples/${temple.id}${path}`;
const addMember = async (who, temple, data) => call(who, 'post', at(temple, '/members'), { gender: 'FEMALE', ...data });

async function sheet(rows) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Members').addRows(rows);
  return Buffer.from(await book.xlsx.writeBuffer());
}
const upload = (who, method, path, buffer, name) =>
  request(app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${tokens[who]}`).attach('file', buffer, name);

beforeAll(async () => {
  await seedRbac(prisma);
  const role = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  await prisma.user.create({
    data: { email: 'root@p2.local', fullName: 'Root', passwordHash: await bcrypt.hash(PASSWORD, 4), roles: { create: { roleId: role.id } } },
  });
  await signIn('root', 'root@p2.local');
  orgA = (await call('root', 'post', '/organisations', { name: 'Org A', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  orgB = (await call('root', 'post', '/organisations', { name: 'Org B', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).body.data;
  templeA = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: orgA.id, code: 'aaa', name: 'Temple A' })).body.data;
  templeB = (await call('root', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: orgB.id, code: 'BBB', name: 'Temple B' })).body.data;

  for (const [who, org] of [['orgA', orgA], ['orgB', orgB]]) {
    const email = `${who.toLowerCase()}@p2.local`;
    expect((await call('root', 'post', '/users', { email, fullName: who, password: PASSWORD, organisationId: org.id, orgAdmin: true })).status).toBe(201);
    await signIn(who, email);
  }
  for (const [who, code] of [['admin', 'TEMPLE_ADMIN'], ['auditor', 'AUDITOR'], ['agent', 'COLLECTION_AGENT'], ['treasurer', 'TREASURER'], ['member', 'MEMBER']]) {
    const email = `${who}@p2.local`;
    const res = await call('orgA', 'post', at(templeA, '/users'), { email, role: code, fullName: who, password: PASSWORD });
    expect(res.status, who).toBe(201);
    await signIn(who, email);
  }
});
afterAll(async () => {
  await rm(env.UPLOAD_DIR, { recursive: true, force: true });
  await prisma.$disconnect();
});

describe('tenant isolation', () => {
  it('hides other temples completely', async () => {
    for (const who of ['orgB', 'admin', 'auditor']) {
      const other = who === 'orgB' ? templeA : templeB;
      for (const path of ['', '/members', '/families', '/committees', '/bank-accounts', '/users']) {
        expect((await call(who, 'get', at(other, path))).status, `${who} ${path}`).toBe(404);
      }
      expect((await addMember(who, other, { name: 'Intruder' })).status).toBe(404);
    }
    expect((await call('orgB', 'get', '/temples')).body.data.map((t) => t.code)).toEqual(['BBB']);
    expect((await call('admin', 'get', '/temples')).body.data.map((t) => t.code)).toEqual(['AAA']);
    expect((await call('admin', 'get', '/organisations')).body.data.map((o) => o.name)).toEqual(['Org A']);
  });

  it("cannot reach another temple's records through its own temple", async () => {
    const theirs = (await addMember('orgB', templeB, { name: 'B Person' })).body.data;
    for (const [method, path, body] of [
      ['get', `/members/${theirs.id}`],
      ['patch', `/members/${theirs.id}`, { name: 'Hijacked' }],
      ['get', `/members/${theirs.id}/history`],
      ['post', '/families', { name: 'Mixed', headMemberId: theirs.id, members: [{ memberId: theirs.id }] }],
    ]) {
      expect((await call('admin', method, at(templeA, path), body)).status, path).toBe(404);
    }
    const own = (await addMember('admin', templeA, { name: 'A Person' })).body.data;
    const family = (await call('admin', 'post', at(templeA, '/families'), { name: 'A only', headMemberId: own.id, members: [{ memberId: own.id }] })).body.data;
    await expect(prisma.familyMember.create({ data: { familyId: family.id, memberId: theirs.id, templeId: templeA.id } })).rejects.toThrow();
  });

  it('keeps organisation admins inside their organisation', async () => {
    expect((await call('orgA', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: orgB.id, code: 'XX', name: 'x' })).status).toBe(403);
    expect((await call('orgA', 'post', '/users', { email: 'z@p2.local', fullName: 'z', password: PASSWORD, organisationId: orgB.id })).status).toBe(403);
    const emails = (await call('orgA', 'get', '/users')).body.data.map((u) => u.email);
    expect(emails).not.toContain('orgb@p2.local');
    expect(emails).not.toContain('root@p2.local');
    expect((await call('orgA', 'post', at(templeA, '/users'), { email: 'orgb@p2.local', role: 'TRUSTEE' })).body.error.code).toBe('EMAIL_UNAVAILABLE');
  });
});

describe('role permissions', () => {
  it('seeds the matrix into the database', async () => {
    const rows = await prisma.rolePermission.findMany({ include: { role: true, permission: true } });
    for (const [role, codes] of Object.entries(MATRIX)) {
      expect(rows.filter((r) => r.role.code === role).map((r) => r.permission.code).sort(), role).toEqual([...codes].sort());
    }
  });

  it('enforces read-only and limited roles', async () => {
    expect((await call('auditor', 'get', at(templeA, '/members'))).status).toBe(200);
    expect((await addMember('auditor', templeA, { name: 'No' })).status).toBe(403);
    expect((await call('auditor', 'patch', at(templeA), { name: 'No' })).status).toBe(403);
    expect((await addMember('agent', templeA, { name: 'No' })).status).toBe(403);
    expect((await call('agent', 'get', at(templeA, '/bank-accounts'))).status).toBe(403);
    expect((await call('member', 'get', at(templeA, '/members'))).status).toBe(403);
    expect((await call('agent', 'get', '/users')).status).toBe(403);
    expect((await call('admin', 'post', '/organisations', { name: 'No', type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' })).status).toBe(403);
    expect((await call('admin', 'post', '/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: orgA.id, code: 'NO', name: 'no' })).status).toBe(403);
  });

  it('blocks privilege escalation', async () => {
    const grant = (who, email, role) => call(who, 'post', at(templeA, '/users'), { email, role, fullName: 'New', password: PASSWORD });
    expect((await grant('admin', 'second@p2.local', 'TEMPLE_ADMIN')).status).toBe(403);
    expect((await grant('admin', 'second@p2.local', 'ORG_ADMIN')).status).toBe(400);
    expect((await grant('admin', 'admin@p2.local', 'TREASURER')).status).toBe(403);
    expect((await grant('auditor', 'x@p2.local', 'TRUSTEE')).status).toBe(403);
    expect((await grant('admin', 'clerk@p2.local', 'ACCOUNTANT')).status).toBe(201);
    expect((await call('orgA', 'post', '/users', { email: 'o2@p2.local', fullName: 'o', password: PASSWORD, orgAdmin: true })).status).toBe(403);
    const self = await prisma.user.findUnique({ where: { email: 'orga@p2.local' } });
    expect((await call('orgA', 'patch', `/users/${self.id}`, { isActive: false })).status).toBe(403);
  });

  it('revoking access and deactivating apply at once', async () => {
    await call('orgA', 'post', at(templeA, '/users'), { email: 'temp@p2.local', role: 'TRUSTEE', fullName: 'Temp', password: PASSWORD });
    await signIn('temp', 'temp@p2.local');
    const user = await prisma.user.findUnique({ where: { email: 'temp@p2.local' } });
    expect((await call('temp', 'get', at(templeA))).status).toBe(200);
    expect((await call('admin', 'delete', at(templeA, `/users/${user.id}/roles/TRUSTEE`))).status).toBe(200);
    expect((await call('temp', 'get', at(templeA))).status).toBe(404);
    expect((await call('orgA', 'patch', `/users/${user.id}`, { isActive: false })).status).toBe(200);
    expect((await call('temp', 'get', '/temples')).status).toBe(401);
  });
});

describe('user account details', () => {
  it('edits name, phone and designation without ending the session or changing the email', async () => {
    await call('orgA', 'post', at(templeA, '/users'), { email: 'detail@p2.local', role: 'TRUSTEE', fullName: 'Detail', password: PASSWORD });
    await signIn('detail', 'detail@p2.local');
    const { id } = await prisma.user.findUnique({ where: { email: 'detail@p2.local' } });
    const patch = (body) => call('orgA', 'patch', `/users/${id}`, body);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ phone: 'x' })).status).toBe(400);
    expect((await patch({ email: 'other@p2.local' })).status).toBe(400);
    expect((await patch({ fullName: 'Detail Kumar', phone: '9840012345', designation: 'Cashier' })).status).toBe(200);
    expect((await call('detail', 'get', at(templeA))).status).toBe(200);
    const row = (await call('orgA', 'get', '/users')).body.data.find((u) => u.id === id);
    expect(row).toMatchObject({ fullName: 'Detail Kumar', phone: '9840012345', designation: 'Cashier', locked: false, mustChangePassword: true });
    expect(row.temples.map((t) => t.role)).toEqual(['TRUSTEE']);
    expect(row.passwordHash).toBeUndefined();
  });
});

describe('password details', () => {
  it('refuses the same password again and remembers when it was changed', async () => {
    await call('orgA', 'post', at(templeA, '/users'), { email: 'pw@p2.local', role: 'TRUSTEE', fullName: 'Pw', password: PASSWORD });
    await signIn('pw', 'pw@p2.local');
    const change = (password) => call('pw', 'post', '/auth/change-password', { currentPassword: PASSWORD, password });
    expect((await change(PASSWORD)).status).toBe(400);
    const res = await change('Another-Pass-77');
    expect(res.status).toBe(200);
    expect(res.body.data.user.passwordChangedAt).toBeTruthy();
  });
});

describe('temples', () => {
  it('registers bank accounts, masks numbers and keeps them out of the audit log', async () => {
    const account = { bankName: 'Indian Bank', accountName: 'Temple A', accountNumber: '123456789012', ifsc: 'idib000a001', branch: 'Town', signatories: 'Trustee and Treasurer' };
    expect((await call('treasurer', 'post', at(templeA, '/bank-accounts'), account)).status).toBe(201);
    expect((await call('treasurer', 'post', at(templeA, '/bank-accounts'), account)).status).toBe(409);
    expect((await call('auditor', 'get', at(templeA, '/bank-accounts'))).body.data[0].accountNumber).toBe('••••••••9012');
    expect((await call('treasurer', 'get', at(templeA, '/bank-accounts'))).body.data[0].accountNumber).toBe('123456789012');
    const log = await prisma.auditLog.findMany({ where: { entity: 'bank_account' } });
    expect(JSON.stringify(log)).not.toContain('123456789012');
  });

  it('manages committees with members of the same temple', async () => {
    const person = (await addMember('admin', templeA, { name: 'Trustee One' })).body.data;
    const board = (await call('admin', 'post', at(templeA, '/committees'), { name: 'Board', kind: 'TRUSTEE_BOARD', formedOn: '2026-04-01' })).body.data;
    expect(board.formedOn).toBe('2026-04-01');
    expect((await call('admin', 'post', at(templeA, '/committees'), { name: 'No date', kind: 'COMMITTEE' })).status).toBe(400);
    expect((await call('admin', 'patch', at(templeA, `/committees/${board.id}`), { termEndsOn: '2026-01-01' })).status).toBe(400);
    const seats = at(templeA, `/committees/${board.id}/members`);
    const bad = await call('admin', 'post', seats, { memberId: person.id, position: 'Chair', startDate: '2026-05-01', endDate: '2026-04-01' });
    expect(bad.status).toBe(400);
    const seat = (await call('admin', 'post', seats, { memberId: person.id, position: 'Chair', startDate: '2026-04-01' })).body.data;
    expect(seat.startDate).toBe('2026-04-01');
    expect((await call('admin', 'get', at(templeA, '/committees'))).body.data[0].members[0].member.name).toBe('Trustee One');
    expect((await call('admin', 'delete', `${seats}/${seat.id}`)).status).toBe(200);
  });
});

describe('deactivated temple', () => {
  it('is read-only until reactivated', async () => {
    await call('orgA', 'patch', at(templeA), { isActive: false });
    expect((await call('admin', 'get', at(templeA, '/members'))).status).toBe(200);
    expect((await addMember('admin', templeA, { name: 'Blocked' })).body.error.code).toBe('TEMPLE_INACTIVE');
    expect((await call('orgA', 'patch', at(templeA), { isActive: true })).status).toBe(200);
  });
});

describe('members and families', () => {
  it('generates unique IDs under concurrent registration', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => addMember('admin', templeA, { name: `Parallel ${i}` })));
    expect(results.map((r) => r.status)).toEqual(Array(8).fill(201));
    const codes = results.map((r) => r.body.data.memberCode);
    expect(new Set(codes).size).toBe(8);
    expect(codes.every((c) => /^AAA-M-\d{6}$/.test(c))).toBe(true);
  });

  it('validates, updates and keeps history', async () => {
    expect((await addMember('admin', templeA, { name: '', phone: 'abc', dateOfBirth: '2999-01-01' })).status).toBe(400);
    const created = (await addMember('admin', templeA, { name: 'Kumar', dateOfBirth: '1980-02-29', phone: '' })).body.data;
    expect(created).toMatchObject({ dateOfBirth: '1980-02-29', phone: null, status: 'ACTIVE' });
    await call('admin', 'patch', at(templeA, `/members/${created.id}`), { status: 'TRANSFERRED' });
    const history = (await call('admin', 'get', at(templeA, `/members/${created.id}/history`))).body.data;
    expect(history[0]).toMatchObject({ action: 'member.update', by: 'admin' });
    expect(history[0].changes).toEqual([{ field: 'status', from: 'ACTIVE', to: 'TRANSFERRED' }]);
    const list = await call('admin', 'get', at(templeA, '/members?q=kum&status=TRANSFERRED&pageSize=1'));
    expect(list.body.meta).toMatchObject({ total: 1, pageSize: 1 });
  });

  it('keeps one family per member and requires the head to belong', async () => {
    const [x, y] = await Promise.all(['Head', 'Spouse'].map(async (name) => (await addMember('admin', templeA, { name })).body.data));
    const families = at(templeA, '/families');
    expect((await call('admin', 'post', families, { name: 'F', headMemberId: x.id })).status).toBe(400);
    const family = (await call('admin', 'post', families, { name: 'F', headMemberId: x.id, members: [{ memberId: x.id }, { memberId: y.id, relationship: 'Spouse' }] })).body.data;
    expect(family.familyCode).toMatch(/^AAA-F-\d{5}$/);
    expect((await call('admin', 'post', families, { name: 'G', headMemberId: y.id, members: [{ memberId: y.id }] })).status).toBe(400);
    expect((await call('admin', 'patch', `${families}/${family.id}`, { members: [{ memberId: y.id }] })).status).toBe(400);
    expect((await call('admin', 'post', families, { name: 'No head' })).status).toBe(400);
    const detailed = await call('admin', 'patch', `${families}/${family.id}`, { kulaDeivam: 'Karuppasamy', nativePlace: 'Theni', phone: '' });
    expect(detailed.body.data).toMatchObject({ kulaDeivam: 'Karuppasamy', nativePlace: 'Theni', phone: null });
    expect((await call('admin', 'delete', `${families}/${family.id}`)).status).toBe(200);
    expect((await call('admin', 'get', at(templeA, `/members/${x.id}`))).body.data.family).toBeNull();
  });

  it('accepts only real JPEG or PNG photos and serves them to permitted users', async () => {
    const person = (await addMember('admin', templeA, { name: 'Photo' })).body.data;
    const path = at(templeA, `/members/${person.id}/photo`);
    expect((await upload('admin', 'put', path, Buffer.from('<script></script>'), 'x.png')).status).toBe(400);
    expect((await upload('admin', 'put', path, Buffer.alloc(1024 * 1024 + 1), 'big.png')).status).toBe(400);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    expect((await upload('admin', 'put', path, png, '../../evil.exe')).status).toBe(200);
    const stored = await prisma.member.findUnique({ where: { id: person.id } });
    expect(stored.photoFile).toMatch(/^[0-9a-f-]{36}\.png$/);
    const served = await call('auditor', 'get', path);
    expect(served.headers['content-type']).toContain('image/png');
    expect((await call('orgB', 'get', path)).status).toBe(404);
    expect((await request(app).get(`/api/v1${path}`)).status).toBe(401);
  });

  it('imports all rows or none, reporting errors by row', async () => {
    const path = at(templeA, '/members/import');
    const count = () => prisma.member.count({ where: { templeId: templeA.id } });
    const before = await count();
    const bad = await upload('admin', 'post', path, await sheet([
      ['Name', 'Phone', 'Date of birth'],
      ['Good Row', '9876543210', '15-08-1990'],
      ['', '123', '31-02-1990'],
      [{ formula: '1+1', result: 2 }],
    ]), 'm.xlsx');
    expect(bad.status).toBe(400);
    expect(new Set(bad.body.error.details.map((d) => d.row))).toEqual(new Set([3, 4]));
    expect(await count()).toBe(before);

    const good = await sheet([['Name', 'Phone', 'Date of birth', 'Gender'], ['Imported One', '9876543210', '15-08-1990', 'male'], ['Imported Two']]);
    expect((await upload('admin', 'post', path, good, 'm.xlsx')).body.data).toEqual({ imported: 2 });
    expect((await upload('admin', 'post', path, good, 'm.xlsx')).status).toBe(400);
    expect(await count()).toBe(before + 2);
    expect((await upload('auditor', 'post', path, good, 'm.xlsx')).status).toBe(403);
    expect((await upload('admin', 'post', path, Buffer.from('nope'), 'm.xlsx')).status).toBe(400);
  });

  it('exports text cells that Excel will not run', async () => {
    await addMember('admin', templeA, { name: '=HYPERLINK("http://evil")' });
    const res = await call('auditor', 'get', at(templeA, '/members/export')).then((r) => r);
    expect(res.status).toBe(200);
    const binary = await request(app)
      .get(`/api/v1${at(templeA, '/members/export?q=HYPERLINK')}`)
      .set('Authorization', `Bearer ${tokens.auditor}`)
      .buffer(true)
      .parse((r, done) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(binary.body);
    const cell = book.worksheets[0].getRow(2).getCell(2);
    expect(cell.type).toBe(ExcelJS.ValueType.String);
  });
});

describe('change password', () => {
  it('needs the current password and ends other sessions', async () => {
    await signIn('old', 'treasurer@p2.local');
    const wrong = await call('treasurer', 'post', '/auth/change-password', { currentPassword: 'nope', password: 'Another-Pass-77' });
    expect(wrong.status).toBe(400);
    const res = await call('treasurer', 'post', '/auth/change-password', { currentPassword: PASSWORD, password: 'Another-Pass-77' });
    expect(res.status).toBe(200);
    expect((await call('old', 'get', '/temples')).status).toBe(401);
    tokens.treasurer = res.body.data.accessToken;
    expect((await call('treasurer', 'get', '/temples')).status).toBe(200);
    await signIn('treasurer', 'treasurer@p2.local', 'Another-Pass-77');
  });
});
