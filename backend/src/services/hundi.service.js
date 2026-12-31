import { prisma } from '../config/db.js';
import { DEFAULT_DENOMINATIONS } from '../constants/accounts.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, sum, ZERO } from '../utils/money.js';
import { removeFile, storeFile } from '../utils/files.js';
import { nextNumbers } from './member.service.js';
import { bankLedger, post, reverse, systemAccount } from './posting.service.js';
import { record } from './temple.service.js';

export const denominationsOf = (temple) => temple.denominations ?? DEFAULT_DENOMINATIONS;
const wrongState = (message = 'This step is not allowed at the current status') => new AppError(409, 'INVALID_STATE', message);
const invalid = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }]);

// ---- boxes ----
const boxView = ({ collections, ...box }) => ({ ...box, installedOn: fromDate(box.installedOn) });

export async function listBoxes(templeId) {
  const rows = await prisma.hundiBox.findMany({
    where: { templeId },
    orderBy: { code: 'asc' },
    include: { collections: { where: { status: { not: 'CANCELLED' } }, orderBy: { businessDate: 'desc' }, take: 1, select: { businessDate: true } } },
  });
  return rows.map((b) => ({ ...boxView(b), lastOpened: fromDate(b.collections[0]?.businessDate) }));
}

const boxData = ({ installedOn, ...body }) => ({ ...body, installedOn: toDate(installedOn) });

async function useSeal(tx, templeId, boxId, sealNumber) {
  const { count } = await tx.hundiSeal.createMany({ data: [{ templeId, boxId, sealNumber }], skipDuplicates: true });
  if (!count) throw new AppError(409, 'SEAL_USED', `Seal number ${sealNumber} has already been used`);
}

export function createBox(req) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const box = await tx.hundiBox.create({ data: { ...boxData(req.body), templeId } });
    await useSeal(tx, templeId, box.id, box.sealNumber);
    await record(tx, req, 'hundi_box.create', 'hundi_box', box.id, null, box);
    return boxView(box);
  });
}

/** The seal changes only by opening the box. */
export function updateBox(req, id) {
  return prisma.$transaction(async (tx) => {
    const before = await tx.hundiBox.findFirst({ where: { id, templeId: req.temple.id } });
    if (!before) throw notFoundError('Hundi box');
    const after = await tx.hundiBox.update({ where: { id }, data: boxData(req.body) });
    await record(tx, req, 'hundi_box.update', 'hundi_box', id, before, after);
    return boxView(after);
  });
}

// ---- counting sessions ----
const include = {
  box: { select: { code: true, location: true } },
  witnesses: { orderBy: { createdAt: 'asc' } },
  lines: true,
  attempts: { orderBy: { attempt: 'asc' } },
  exceptions: { orderBy: { createdAt: 'asc' } },
  valuables: { orderBy: { createdAt: 'asc' } },
};

async function view(db, temple, row) {
  const ids = [row.createdBy, row.countedBy, row.verifiedBy, row.postedBy, row.depositedBy, row.differenceApproved, ...row.attempts.flatMap((a) => [a.countedBy, a.rejectedBy])].filter(Boolean);
  const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } });
  const attachments = await db.attachment.findMany({
    where: { templeId: temple.id, recordId: { in: [row.id, ...row.valuables.map((v) => v.id)] } },
    select: { id: true, entity: true, recordId: true, originalName: true },
    orderBy: { createdAt: 'asc' },
  });
  const difference = row.depositedAmount ? row.depositedAmount.minus(row.cashTotal) : null;
  return {
    ...row,
    businessDate: fromDate(row.businessDate),
    depositDate: fromDate(row.depositDate),
    lines: row.lines.filter((l) => l.attempt === row.attempt),
    attachments,
    difference,
    awaitingApproval: row.status === 'POSTED' && row.depositedAmount !== null,
    names: Object.fromEntries(users.map((u) => [u.id, u.fullName])),
    denominations: denominationsOf(temple),
  };
}

async function find(db, temple, id) {
  const row = await db.hundiCollection.findFirst({ where: { id, templeId: temple.id }, include });
  if (!row) throw notFoundError('Hundi collection');
  return row;
}
export const getCollection = async (temple, id) => view(prisma, temple, await find(prisma, temple, id));

export async function listCollections(templeId, { boxId, status, from, to, page, pageSize }) {
  const where = { templeId, boxId, status, businessDate: from || to ? { gte: toDate(from), lte: toDate(to) } : undefined };
  const [rows, total] = await Promise.all([
    prisma.hundiCollection.findMany({ where, include: { box: include.box }, orderBy: { openedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.hundiCollection.count({ where }),
  ]);
  return { data: rows.map((r) => ({ ...r, businessDate: fromDate(r.businessDate), depositDate: fromDate(r.depositDate) })), meta: { page, pageSize, total } };
}

export function openBox(req) {
  const templeId = req.temple.id;
  const { boxId, openedAt, sealFound, mismatchNote, newSealNumber, keyHolders, witnesses } = req.body;
  if (witnesses.length < req.temple.hundiMinWitnesses) {
    throw invalid('witnesses', `At least ${req.temple.hundiMinWitnesses} witnesses are required`);
  }
  const at = new Date(openedAt);
  if (at > new Date(Date.now() + 5 * 60_000)) throw invalid('openedAt', 'Opening time cannot be in the future');

  return prisma.$transaction(async (tx) => {
    const box = await tx.hundiBox.findFirst({ where: { id: boxId, templeId, isActive: true } });
    if (!box) throw notFoundError('Hundi box');
    if (await tx.hundiCollection.findFirst({ where: { boxId, status: { in: ['DRAFT', 'COUNTED', 'VERIFIED'] } } })) {
      throw new AppError(409, 'SESSION_OPEN', 'This box already has a count in progress');
    }
    const sealMismatch = sealFound !== box.sealNumber;
    if (sealMismatch && !mismatchNote) throw invalid('mismatchNote', `Seal found does not match ${box.sealNumber}. Explain why`);
    await useSeal(tx, templeId, boxId, newSealNumber);
    const n = await nextNumbers(tx, templeId, 'HC');
    const row = await tx.hundiCollection.create({
      data: {
        templeId, boxId, refNo: `${req.temple.code}-H-${String(n).padStart(5, '0')}`, openedAt: at,
        businessDate: toDate(at.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })),
        sealFound, sealMismatch, mismatchNote, newSealNumber, keyHolders, createdBy: req.user.id,
      },
    });
    await tx.hundiWitness.createMany({ data: witnesses.map((w) => ({ ...w, templeId, collectionId: row.id })) });
    await tx.hundiBox.update({ where: { id: boxId }, data: { sealNumber: newSealNumber } });
    await record(tx, req, 'hundi.open', 'hundi_collection', row.id, null, { refNo: row.refNo, sealFound, sealMismatch, newSealNumber });
    return view(tx, req.temple, await find(tx, req.temple, row.id));
  });
}

/** Moves a session from one of `from` to a new state; only one concurrent request wins. */
async function transition(req, id, from, action, work) {
  return prisma.$transaction(async (tx) => {
    const row = await find(tx, req.temple, id);
    if (!from.includes(row.status)) throw wrongState();
    const claimed = await tx.hundiCollection.updateMany({ where: { id, status: row.status, updatedAt: row.updatedAt }, data: { updatedAt: new Date() } });
    if (claimed.count !== 1) throw wrongState('The record changed. Reload and try again');
    const data = await work(tx, row);
    await tx.hundiCollection.update({ where: { id }, data });
    await record(tx, req, action, 'hundi_collection', id, { status: row.status }, { status: data.status ?? row.status, reason: req.body?.reason });
    return view(tx, req.temple, await find(tx, req.temple, id));
  });
}

export function saveCount(req, id) {
  const { lines, exceptions } = req.body;
  const allowed = new Set(denominationsOf(req.temple).map((d) => `${d.kind}:${d.value}`));
  const keys = lines.map((l) => `${l.kind}:${l.denomination}`);
  if (keys.some((k) => !allowed.has(k)) || new Set(keys).size !== keys.length) throw invalid('lines', 'Unknown or repeated denomination');
  return transition(req, id, ['DRAFT'], 'hundi.count', async (tx, row) => {
    // Every amount is calculated here; the client sends only quantities.
    const data = lines.filter((l) => l.quantity > 0).map((l) => ({
      ...l, templeId: req.temple.id, collectionId: id, attempt: row.attempt, amount: new Decimal(l.denomination).times(l.quantity),
    }));
    await tx.hundiCountLine.deleteMany({ where: { collectionId: id, attempt: row.attempt } });
    await tx.hundiCountLine.createMany({ data });
    await tx.hundiException.deleteMany({ where: { collectionId: id } });
    await tx.hundiException.createMany({ data: exceptions.map((e) => ({ ...e, templeId: req.temple.id, collectionId: id })) });
    return { status: 'COUNTED', cashTotal: sum(data.map((l) => l.amount)), countedBy: req.user.id };
  });
}

export const verifyCount = (req, id) =>
  transition(req, id, ['COUNTED'], 'hundi.verify', (_tx, row) => {
    if (row.countedBy === req.user.id) throw new AppError(403, 'SAME_PERSON', 'The person who entered the count cannot verify it');
    return { status: 'VERIFIED', verifiedBy: req.user.id, verifiedAt: new Date() };
  });

const blank = {
  status: 'DRAFT', cashTotal: ZERO, countedBy: null, verifiedBy: null, verifiedAt: null, postedBy: null, journalEntryId: null,
  bankAccountId: null, depositedAmount: null, depositDate: null, slipNumber: null, differenceReason: null, depositedBy: null,
  differenceApproved: null, depositEntryId: null,
};

/** Keeps the rejected count and starts a new attempt. */
async function newAttempt(tx, req, row) {
  await tx.hundiAttempt.create({
    data: { templeId: req.temple.id, collectionId: row.id, attempt: row.attempt, total: row.cashTotal, countedBy: row.countedBy, rejectedBy: req.user.id, reason: req.body.reason },
  });
  return { ...blank, attempt: row.attempt + 1 };
}

export const rejectCount = (req, id) => transition(req, id, ['COUNTED', 'VERIFIED'], 'hundi.reject', (tx, row) => newAttempt(tx, req, row));

export const cancelSession = (req, id) =>
  transition(req, id, ['DRAFT'], 'hundi.cancel', () => ({ status: 'CANCELLED' }));

export const postCollection = (req, id) =>
  transition(req, id, ['VERIFIED'], 'hundi.post', async (tx, row) => {
    // A box holding only valuables has no cash to post.
    if (row.cashTotal.isZero()) return { status: 'POSTED', postedBy: req.user.id };
    const entry = await post(tx, req.temple, {
      date: fromDate(row.businessDate), type: 'HUNDI', narration: `Hundi ${row.refNo}, box ${row.box.code}`,
      sourceType: 'hundi_collection', sourceId: id, createdBy: row.countedBy, approvedBy: row.verifiedBy, postedBy: req.user.id,
      lines: [
        { accountId: await systemAccount(tx, req.temple.id, 'CASH'), debit: row.cashTotal },
        { accountId: await systemAccount(tx, req.temple.id, 'HUNDI_INCOME'), credit: row.cashTotal },
      ],
    });
    return { status: 'POSTED', postedBy: req.user.id, journalEntryId: entry.id };
  });

async function postDeposit(tx, req, row, { approvedBy }) {
  const difference = row.depositedAmount.minus(row.cashTotal);
  const account = (key) => systemAccount(tx, req.temple.id, key);
  const lines = [
    { accountId: await bankLedger(tx, req.temple.id, row.bankAccountId), debit: row.depositedAmount },
    { accountId: await account('CASH'), credit: row.cashTotal },
  ];
  if (difference.isNegative()) lines.push({ accountId: await account('HUNDI_SHORTAGE'), debit: difference.negated() });
  if (difference.isPositive() && !difference.isZero()) lines.push({ accountId: await account('HUNDI_EXCESS'), credit: difference });
  return post(tx, req.temple, {
    date: fromDate(row.depositDate), type: 'HUNDI_DEPOSIT', narration: `Deposit of ${row.refNo}, slip ${row.slipNumber}`,
    sourceType: 'hundi_collection', sourceId: row.id, createdBy: row.depositedBy, approvedBy, postedBy: req.user.id, lines,
  });
}

export const deposit = (req, id) =>
  transition(req, id, ['POSTED'], 'hundi.deposit', async (tx, row) => {
    const { bankAccountId, amount, date, slipNumber, differenceReason } = req.body;
    if (row.depositedAmount !== null) throw wrongState('A deposit is already waiting for approval');
    if (row.cashTotal.isZero()) throw wrongState('There is no cash to deposit');
    if (date < fromDate(row.businessDate)) throw invalid('date', 'Deposit date is before the box was opened');
    // A slip from before a reversal or recount does not count for this deposit.
    const since = row.attempts.at(-1)?.createdAt;
    if (!(await tx.attachment.findFirst({ where: { templeId: req.temple.id, recordId: id, entity: 'DEPOSIT_SLIP', createdAt: since ? { gt: since } : undefined } }))) {
      throw new AppError(400, 'SLIP_REQUIRED', 'Attach the bank slip first');
    }
    const data = { bankAccountId, depositedAmount: new Decimal(amount), depositDate: toDate(date), slipNumber, depositedBy: req.user.id };
    await bankLedger(tx, req.temple.id, bankAccountId);
    if (!data.depositedAmount.equals(row.cashTotal)) {
      // The verified count never changes: the difference waits for a second person.
      if (!differenceReason) throw invalid('differenceReason', 'The amount differs from the count. Give a reason');
      return { ...data, differenceReason };
    }
    const entry = await postDeposit(tx, req, { ...row, ...data }, {});
    return { ...data, status: 'DEPOSITED', depositEntryId: entry.id };
  });

export const approveDifference = (req, id) =>
  transition(req, id, ['POSTED'], 'hundi.difference_approve', async (tx, row) => {
    if (row.depositedAmount === null) throw wrongState('No deposit is waiting for approval');
    if (row.depositedBy === req.user.id) throw new AppError(403, 'SAME_PERSON', 'Someone else must approve the difference');
    const entry = await postDeposit(tx, req, row, { approvedBy: req.user.id });
    return { status: 'DEPOSITED', differenceApproved: req.user.id, depositEntryId: entry.id };
  });

export const rejectDifference = (req, id) =>
  transition(req, id, ['POSTED'], 'hundi.difference_reject', (_tx, row) => {
    if (row.depositedAmount === null) throw wrongState('No deposit is waiting for approval');
    return { bankAccountId: null, depositedAmount: null, depositDate: null, slipNumber: null, differenceReason: null, depositedBy: null };
  });

/** Posted counts are never edited: reverse the entries and count again. */
export const reverseCollection = (req, id) =>
  transition(req, id, ['POSTED', 'DEPOSITED'], 'hundi.reverse', async (tx, row) => {
    if (await tx.hundiCollection.findFirst({ where: { boxId: row.boxId, id: { not: id }, status: { in: ['DRAFT', 'COUNTED', 'VERIFIED'] } } })) {
      throw new AppError(409, 'SESSION_OPEN', 'Finish the count in progress for this box first');
    }
    const narration = `Reversal of ${row.refNo}: ${req.body.reason}`;
    for (const entryId of [row.depositEntryId, row.journalEntryId].filter(Boolean)) {
      await reverse(tx, req.temple, entryId, { narration, userId: req.user.id });
    }
    return newAttempt(tx, req, row);
  });

// ---- valuables and attachments ----
export function addValuable(req, id) {
  return prisma.$transaction(async (tx) => {
    const row = await find(tx, req.temple, id);
    if (!['DRAFT', 'COUNTED'].includes(row.status)) throw wrongState();
    const item = await tx.hundiValuable.create({ data: { ...req.body, templeId: req.temple.id, collectionId: id } });
    await record(tx, req, 'hundi_valuable.create', 'hundi_valuable', item.id, null, item);
    return item;
  });
}

export function removeValuable(req, id, valuableId) {
  return prisma.$transaction(async (tx) => {
    const row = await find(tx, req.temple, id);
    const item = row.valuables.find((v) => v.id === valuableId);
    if (!item) throw notFoundError('Item');
    if (row.status !== 'DRAFT') throw wrongState();
    await tx.hundiValuable.delete({ where: { id: valuableId } });
    await record(tx, req, 'hundi_valuable.delete', 'hundi_valuable', valuableId, item, null);
  });
}

export async function attach(req, id, { entity, valuableId }) {
  const row = await find(prisma, req.temple, id);
  if (valuableId && !row.valuables.some((v) => v.id === valuableId)) throw notFoundError('Item');
  const name = await storeFile(req.file, 'attachments', ['.jpg', '.png', '.pdf']);
  try {
    return await prisma.$transaction(async (tx) => {
      const saved = await tx.attachment.create({
        data: {
          templeId: req.temple.id, entity, recordId: valuableId ?? id, fileName: name,
          originalName: req.file.originalname.slice(-100), createdBy: req.user.id,
        },
        select: { id: true, entity: true, originalName: true },
      });
      await record(tx, req, 'attachment.create', 'attachment', saved.id, null, saved);
      return saved;
    });
  } catch (error) {
    await removeFile('attachments', name);
    throw error;
  }
}

export async function findAttachment(temple, id) {
  const row = await prisma.attachment.findFirst({ where: { id, templeId: temple.id } });
  if (!row) throw notFoundError('File');
  return row;
}

// ---- digital hundi: from bank data, never mixed into the physical count ----
export const listDigital = async (templeId) =>
  (await prisma.hundiDigital.findMany({ where: { templeId }, orderBy: { date: 'desc' }, take: 200 })).map((r) => ({ ...r, date: fromDate(r.date) }));

export function addDigital(req) {
  const templeId = req.temple.id;
  const { date, amount, bankAccountId, reference } = req.body;
  return prisma.$transaction(async (tx) => {
    if (await tx.hundiDigital.findUnique({ where: { templeId_reference: { templeId, reference } } })) {
      throw new AppError(409, 'DUPLICATE_REFERENCE', 'This reference is already recorded');
    }
    const row = await tx.hundiDigital.create({
      data: {
        templeId, date: toDate(date), amount: new Decimal(amount), bankAccountId, reference, createdBy: req.user.id,
        journalEntryId: crypto.randomUUID(),
      },
    });
    await post(tx, req.temple, {
      id: row.journalEntryId, date, type: 'DIGITAL_HUNDI', narration: `Digital Hundi ${reference}`,
      sourceType: 'hundi_digital', sourceId: row.id, createdBy: req.user.id,
      lines: [
        { accountId: await bankLedger(tx, templeId, bankAccountId), debit: amount },
        { accountId: await systemAccount(tx, templeId, 'HUNDI_INCOME'), credit: amount },
      ],
    });
    await record(tx, req, 'hundi_digital.create', 'hundi_digital', row.id, null, { date, amount, reference });
    return row;
  });
}

export function reverseDigital(req, id) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.hundiDigital.findFirst({ where: { id, templeId: req.temple.id } });
    if (!row) throw notFoundError('Entry');
    if (await tx.journalEntry.findFirst({ where: { reversalOfId: row.journalEntryId }, select: { id: true } })) throw wrongState('Already reversed');
    await reverse(tx, req.temple, row.journalEntryId, { narration: `Reversal of digital Hundi ${row.reference}: ${req.body.reason}`, userId: req.user.id });
    // Frees the bank reference so the correct entry can be recorded.
    await tx.hundiDigital.update({ where: { id }, data: { reference: `${row.reference} (reversed ${Date.now()})` } });
    await record(tx, req, 'hundi_digital.reverse', 'hundi_digital', id, row, { reason: req.body.reason });
  });
}

// ---- reports ----
export async function report(temple, { from, to, boxId }) {
  const templeId = temple.id;
  const rows = await prisma.hundiCollection.findMany({
    where: { templeId, boxId, status: { in: ['POSTED', 'DEPOSITED'] }, businessDate: { gte: toDate(from), lte: toDate(to) } },
    include: { box: { select: { code: true, location: true } }, lines: true, valuables: true },
    orderBy: { businessDate: 'asc' },
  });
  const group = (list, key) => list.reduce((map, item) => map.set(key(item), [...(map.get(key(item)) ?? []), item]), new Map());
  const lines = rows.flatMap((r) => r.lines.filter((l) => l.attempt === r.attempt));
  const brief = (r) => ({ id: r.id, refNo: r.refNo, box: r.box.code, date: fromDate(r.businessDate), counted: r.cashTotal });
  return {
    total: sum(rows.map((r) => r.cashTotal)),
    byBox: [...group(rows, (r) => r.box.code)].map(([box, list]) => ({ box, location: list[0].box.location, count: list.length, total: sum(list.map((r) => r.cashTotal)) })),
    byDate: [...group(rows, (r) => fromDate(r.businessDate))].map(([date, list]) => ({ date, count: list.length, total: sum(list.map((r) => r.cashTotal)) })),
    denominations: [...group(lines, (l) => `${l.kind}:${l.denomination}`).values()]
      .map((list) => ({ kind: list[0].kind, denomination: list[0].denomination, quantity: list.reduce((n, l) => n + l.quantity, 0), amount: sum(list.map((l) => l.amount)) }))
      .sort((a, b) => b.denomination - a.denomination),
    pendingDeposits: rows.filter((r) => r.status === 'POSTED' && !r.cashTotal.isZero()).map(brief),
    differences: rows
      .filter((r) => r.depositedAmount && !r.depositedAmount.equals(r.cashTotal))
      .map((r) => ({ ...brief(r), deposited: r.depositedAmount, difference: r.depositedAmount.minus(r.cashTotal), reason: r.differenceReason, approved: r.status === 'DEPOSITED' })),
    valuables: rows.flatMap((r) => r.valuables.map((v) => ({ id: v.id, refNo: r.refNo, kind: v.kind, description: v.description, weightGrams: v.weightGrams, custody: v.custody }))),
  };
}
