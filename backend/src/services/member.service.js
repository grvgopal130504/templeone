import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { record } from './temple.service.js';

const include = { familyLink: { include: { family: { select: { id: true, familyCode: true, name: true, headMemberId: true } } } } };

export const memberView = ({ photoFile, familyLink, ...m }) => ({
  ...m,
  dateOfBirth: fromDate(m.dateOfBirth),
  joinedOn: fromDate(m.joinedOn),
  weddingDate: fromDate(m.weddingDate),
  hasPhoto: Boolean(photoFile),
  family: familyLink
    ? { ...familyLink.family, relationship: familyLink.relationship, isHead: familyLink.family.headMemberId === m.id }
    : null,
});

const toData = ({ dateOfBirth, joinedOn, weddingDate, ...rest }) => ({ ...rest, dateOfBirth: toDate(dateOfBirth), joinedOn: toDate(joinedOn), weddingDate: toDate(weddingDate) });

/** Reserves `count` numbers inside the caller's transaction and returns the first. */
export async function nextNumbers(tx, templeId, series, count = 1) {
  const [{ last_value: last }] = await tx.$queryRaw`
    INSERT INTO temple_counters (temple_id, series, last_value, updated_at)
    VALUES (${templeId}::uuid, ${series}, ${count}, now())
    ON CONFLICT (temple_id, series)
    DO UPDATE SET last_value = temple_counters.last_value + ${count}, updated_at = now()
    RETURNING last_value`;
  return last - count + 1;
}
export const code = (temple, series, n) => `${temple.code}-${series}-${String(n).padStart(series === 'M' ? 6 : 5, '0')}`;

export const searchWhere = (templeId, { q, status }) => ({
  templeId,
  status,
  OR: q ? ['name', 'nameTa', 'memberCode', 'phone'].map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) : undefined,
});

export async function listMembers(temple, query) {
  const where = searchWhere(temple.id, query);
  const [rows, total] = await Promise.all([
    prisma.member.findMany({ where, include, orderBy: [{ name: 'asc' }, { memberCode: 'asc' }], skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
    prisma.member.count({ where }),
  ]);
  return { data: rows.map(memberView), meta: { page: query.page, pageSize: query.pageSize, total } };
}

export async function findMember(temple, id, db = prisma) {
  const member = await db.member.findFirst({ where: { id, templeId: temple.id }, include });
  if (!member) throw notFoundError('Member');
  return member;
}

export function createMember(req) {
  return prisma.$transaction(async (tx) => {
    const n = await nextNumbers(tx, req.temple.id, 'M');
    const member = await tx.member.create({
      data: { ...toData(req.body), templeId: req.temple.id, memberCode: code(req.temple, 'M', n), createdBy: req.user.id },
      include,
    });
    await record(tx, req, 'member.create', 'member', member.id, null, memberView(member));
    return memberView(member);
  });
}

export function updateMember(req, id) {
  return prisma.$transaction(async (tx) => {
    const before = await findMember(req.temple, id, tx);
    const after = await tx.member.update({ where: { id }, data: toData(req.body), include });
    await record(tx, req, 'member.update', 'member', id, memberView(before), memberView(after));
    return memberView(after);
  });
}

export async function memberHistory(temple, id) {
  await findMember(temple, id);
  const rows = await prisma.auditLog.findMany({
    where: { templeId: temple.id, entity: 'member', recordId: id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const actors = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.actorId).filter(Boolean) } }, select: { id: true, fullName: true } });
  const names = new Map(actors.map((a) => [a.id, a.fullName]));
  return rows.map((r) => {
    const changes = r.before && r.after
      ? Object.keys(r.after)
          .filter((k) => k !== 'updatedAt' && JSON.stringify(r.after[k]) !== JSON.stringify(r.before[k]))
          .map((field) => ({ field, from: r.before[field], to: r.after[field] }))
      : [];
    return { id: r.id, action: r.action, at: r.createdAt, by: names.get(r.actorId) ?? null, changes };
  });
}

// ---- photos ----
const SIGNATURES = [
  { ext: '.jpg', type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { ext: '.png', type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];
const photoDir = () => path.resolve(env.UPLOAD_DIR, 'members');

export async function savePhoto(req, id) {
  if (!req.file) throw new AppError(400, 'BAD_UPLOAD', 'Choose a file');
  // The declared type and file name are ignored: only the content decides.
  const kind = SIGNATURES.find((s) => s.bytes.every((b, i) => req.file.buffer[i] === b));
  if (!kind) throw new AppError(400, 'BAD_UPLOAD', 'Only JPEG and PNG images are accepted');
  await findMember(req.temple, id);
  const name = `${randomUUID()}${kind.ext}`;
  await mkdir(photoDir(), { recursive: true });
  await writeFile(path.join(photoDir(), name), req.file.buffer);
  const previous = await prisma
    .$transaction(async (tx) => {
      const before = await findMember(req.temple, id, tx);
      await tx.member.update({ where: { id }, data: { photoFile: name } });
      await record(tx, req, 'member.photo', 'member', id, null, null);
      return before.photoFile;
    })
    .catch(async (error) => {
      await unlink(path.join(photoDir(), name)).catch(() => {});
      throw error;
    });
  if (previous) await unlink(path.join(photoDir(), previous)).catch(() => {});
}

export async function photoPath(temple, id) {
  const { photoFile } = await findMember(temple, id);
  if (!photoFile) throw notFoundError('Photo');
  const type = SIGNATURES.find((s) => photoFile.endsWith(s.ext)).type;
  return { file: path.join(photoDir(), photoFile), type };
}
