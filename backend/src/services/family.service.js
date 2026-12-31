import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { notFoundError } from '../utils/data.js';
import { code, nextNumbers } from './member.service.js';
import { record } from './temple.service.js';

const include = { members: { include: { member: { select: { name: true, memberCode: true, status: true } } }, orderBy: { createdAt: 'asc' } } };
const view = (f) => ({
  ...f,
  members: f.members.map((m) => ({ memberId: m.memberId, relationship: m.relationship, isHead: m.memberId === f.headMemberId, ...m.member })),
});

export async function listFamilies(temple, { q, page, pageSize }) {
  const where = {
    templeId: temple.id,
    OR: q ? ['name', 'nameTa', 'familyCode', 'phone', 'nativePlace'].map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) : undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.family.findMany({ where, include, orderBy: [{ name: 'asc' }, { familyCode: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.family.count({ where }),
  ]);
  return { data: rows.map(view), meta: { page, pageSize, total } };
}

const invalid = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }]);

async function assertMembers(tx, templeId, familyId, members) {
  const ids = members.map((m) => m.memberId);
  if ((await tx.member.count({ where: { id: { in: ids }, templeId } })) !== ids.length) throw notFoundError('Member');
  const taken = await tx.familyMember.findFirst({ where: { memberId: { in: ids }, NOT: familyId ? { familyId } : undefined }, include: { member: true } });
  if (taken) throw invalid('members', `${taken.member.name} already belongs to another family`);
}

export function saveFamily(req, id) {
  const templeId = req.temple.id;
  const { members, ...data } = req.body;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.family.findFirst({ where: { id, templeId }, include }) : null;
    if (id && !before) throw notFoundError('Family');
    if (members) await assertMembers(tx, templeId, id, members);
    const head = data.headMemberId === undefined ? before?.headMemberId : data.headMemberId;
    const memberIds = (members ?? before.members).map((m) => m.memberId);
    if (head && !memberIds.includes(head)) throw invalid('headMemberId', 'The family head must be a member of the family');

    const family = id
      ? await tx.family.update({ where: { id }, data })
      : await tx.family.create({ data: { ...data, templeId, createdBy: req.user.id, familyCode: code(req.temple, 'F', await nextNumbers(tx, templeId, 'F')) } });
    if (members) {
      await tx.familyMember.deleteMany({ where: { familyId: family.id } });
      await tx.familyMember.createMany({ data: members.map((m) => ({ ...m, familyId: family.id, templeId })) });
    }
    const after = await tx.family.findUnique({ where: { id: family.id }, include });
    await record(tx, req, id ? 'family.update' : 'family.create', 'family', family.id, before && view(before), view(after));
    return view(after);
  });
}

export function removeFamily(req, id) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.family.findFirst({ where: { id, templeId: req.temple.id }, include });
    if (!before) throw notFoundError('Family');
    await tx.family.delete({ where: { id } });
    await record(tx, req, 'family.delete', 'family', id, view(before), null);
  });
}
