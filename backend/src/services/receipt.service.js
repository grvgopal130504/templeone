import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal } from '../utils/money.js';
import { festivalLink, assertNotSettled } from './festival.link.js';
import { nextNumbers } from './member.service.js';
import { bankLedger, openYear, post, reverse, systemAccount } from './posting.service.js';
import { record } from './temple.service.js';

const include = {
  sandha: { include: { subscription: { select: { name: true } } } },
  donation: { include: { fund: { select: { name: true, nameTa: true } } } },
};
export const receiptView = (r) => ({
  ...r,
  date: fromDate(r.date),
  idempotencyKey: undefined,
  // The full PAN is printed on the donor's receipt only.
  donation: r.donation?.donorPan ? { ...r.donation, donorPan: `••••••${r.donation.donorPan.slice(-4)}` } : r.donation,
});

/** Collectors without collection:read_all see only what they collected. */
export const ownOnly = (req) => (req.temple.permissions.includes('collection:read_all') ? {} : { collectedBy: req.user.id });

export async function findReceipt(req, id, db = prisma) {
  const receipt = await db.receipt.findFirst({ where: { id, templeId: req.temple.id, ...ownOnly(req) }, include });
  if (!receipt) throw notFoundError('Receipt');
  return receipt;
}

/**
 * Collection, receipt, journal entry and audit log commit together or not at all.
 * `link` writes the collection row for the receipt.
 */
export async function issueReceipt(req, { series, category, payerName, memberId, incomeKey, fundId, link }) {
  const { date, amount, method, idempotencyKey } = req.body;
  const reference = method === 'CASH' ? null : req.body.reference;
  const bankAccountId = method === 'CASH' ? null : req.body.bankAccountId;
  if (method !== 'CASH' && !reference) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter the transaction reference', [{ field: 'reference', message: 'Required' }]);
  }
  const templeId = req.temple.id;

  // A repeated request returns the receipt already issued instead of charging twice.
  const replay = async () => {
    const found = await prisma.receipt.findUnique({ where: { templeId_idempotencyKey: { templeId, idempotencyKey } }, include });
    if (!found) return null;
    const same = found.amount.equals(amount) && found.category === category && found.payerName === payerName && fromDate(found.date) === date && found.method === method;
    if (!same) throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'This request key was already used for a different payment');
    return { ...receiptView(found), replayed: true };
  };
  const earlier = await replay();
  if (earlier) return earlier;

  try {
    return await prisma.$transaction(async (tx) => {
      const id = randomUUID();
      const links = await festivalLink(tx, templeId, req.body);
      const year = await openYear(tx, req.temple, date);
      const number = await nextNumbers(tx, templeId, `RCPT-${series}-${year.label}`);
      const receiptNo = `${req.temple.code}/${year.label}/${series}/${String(number).padStart(6, '0')}`;
      const debit = method === 'CASH' ? await systemAccount(tx, templeId, 'CASH') : await bankLedger(tx, templeId, bankAccountId);
      const credit = await systemAccount(tx, templeId, incomeKey);
      const entry = await post(tx, req.temple, {
        date, type: series === 'SDH' ? 'SANDHA' : 'DONATION', narration: `Receipt ${receiptNo}`,
        sourceType: 'receipt', sourceId: id, createdBy: req.user.id,
        lines: [{ accountId: debit, debit: amount }, { accountId: credit, credit: amount, fundId }],
      });
      await tx.receipt.create({
        data: {
          ...links, id, templeId, financialYearId: year.id, series, number, receiptNo, date: toDate(date), memberId, payerName, category,
          payerPhone: req.body.payerPhone, inNameOf: req.body.anonymous ? null : req.body.inNameOf, remarks: req.body.remarks,
          amount: new Decimal(amount), method, reference, bankAccountId, collectedBy: req.user.id, journalEntryId: entry.id, idempotencyKey,
        },
      });
      await link(tx, id);
      await record(tx, req, 'receipt.create', 'receipt', id, null, { receiptNo, amount, method, category });
      return receiptView(await tx.receipt.findUnique({ where: { id }, include }));
    });
  } catch (error) {
    if (error.code !== 'P2002') throw error;
    // Either the same request raced itself, or the payment reference is already on a receipt.
    const raced = await replay();
    if (raced) return raced;
    throw new AppError(409, 'DUPLICATE_REFERENCE', 'This payment reference is already on a receipt');
  }
}

export async function listReceipts(req, { q, from, to, series, status, memberId, page, pageSize }) {
  const where = {
    templeId: req.temple.id,
    ...ownOnly(req),
    series, status, memberId,
    date: from || to ? { gte: toDate(from), lte: toDate(to) } : undefined,
    OR: q ? ['receiptNo', 'payerName', 'payerPhone', 'inNameOf', 'reference'].map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) : undefined,
  };
  const [rows, total, issued] = await Promise.all([
    prisma.receipt.findMany({ where, include, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.receipt.count({ where }),
    prisma.receipt.aggregate({ where: { AND: [where, { status: 'ISSUED' }] }, _sum: { amount: true } }),
  ]);
  return { data: rows.map(receiptView), meta: { page, pageSize, total, sum: issued._sum.amount ?? '0' } };
}

/** A member's own payments and those made for their family. */
export async function memberPayments(req, memberId) {
  const member = await prisma.member.findFirst({ where: { id: memberId, templeId: req.temple.id }, include: { familyLink: true } });
  if (!member) throw notFoundError('Member');
  const rows = await prisma.receipt.findMany({
    where: {
      templeId: req.temple.id,
      ...ownOnly(req),
      OR: [{ memberId }, ...(member.familyLink ? [{ sandha: { familyId: member.familyLink.familyId } }] : [])],
    },
    include,
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: 100,
  });
  return rows.map(receiptView);
}

export function cancelReceipt(req, id) {
  const { reason } = req.body;
  return prisma.$transaction(async (tx) => {
    const receipt = await findReceipt(req, id, tx);
    await assertNotSettled(tx, req.temple.id, receipt.festivalId);
    // Only one request can move ISSUED to CANCELLED.
    const { count } = await tx.receipt.updateMany({
      where: { id, status: 'ISSUED' },
      data: { status: 'CANCELLED', cancelReason: reason, cancelledBy: req.user.id, cancelledAt: new Date() },
    });
    if (count !== 1) throw new AppError(409, 'INVALID_STATE', 'This receipt is already cancelled');
    await reverse(tx, req.temple, receipt.journalEntryId, { narration: `Cancelled ${receipt.receiptNo}: ${reason}`, userId: req.user.id });
    await record(tx, req, 'receipt.cancel', 'receipt', id, { status: 'ISSUED' }, { status: 'CANCELLED', reason, receiptNo: receipt.receiptNo });
    return receiptView(await tx.receipt.findUnique({ where: { id }, include }));
  });
}
