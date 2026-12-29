import { prisma } from '../config/db.js';
import { DEFAULT_FUNDS, FUND_KINDS } from '../constants/accounts.js';
import { AppError } from '../utils/http.js';
import { notFoundError } from '../utils/data.js';
import { issueReceipt } from './receipt.service.js';
import { record } from './temple.service.js';

export async function listFunds(templeId) {
  const read = () => prisma.donationFund.findMany({ where: { templeId }, orderBy: { createdAt: 'asc' } });
  let funds = await read();
  if (!funds.length) {
    await prisma.donationFund.createMany({ data: DEFAULT_FUNDS.map((f) => ({ ...f, templeId })), skipDuplicates: true });
    funds = await read();
  }
  const totals = await prisma.journalEntryLine.groupBy({ by: ['fundId'], where: { templeId, fundId: { not: null } }, _sum: { debit: true, credit: true } });
  return funds.map((f) => {
    const t = totals.find((x) => x.fundId === f.id);
    // Net of reversals, straight from the ledger.
    return { ...f, received: t ? t._sum.credit.minus(t._sum.debit) : '0' };
  });
}

export function saveFund(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.donationFund.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Fund');
    const after = id ? await tx.donationFund.update({ where: { id }, data: req.body }) : await tx.donationFund.create({ data: { ...req.body, templeId } });
    await record(tx, req, id ? 'fund.update' : 'fund.create', 'donation_fund', after.id, before, after);
    return after;
  });
}

export async function collectDonation(req) {
  const templeId = req.temple.id;
  const { fundId, anonymous } = req.body;
  const fund = await prisma.donationFund.findFirst({ where: { id: fundId, templeId, isActive: true } });
  if (!fund) throw notFoundError('Fund');

  // An anonymous gift stores nothing that identifies the donor.
  let memberId = anonymous ? null : (req.body.memberId ?? null);
  let payerName = anonymous ? 'Anonymous' : req.body.donorName;
  if (memberId) {
    const member = await prisma.member.findFirst({ where: { id: memberId, templeId } });
    if (!member) throw notFoundError('Member');
    payerName = member.name;
  }
  if (!payerName) throw new AppError(400, 'VALIDATION_ERROR', 'Enter the donor name or mark it anonymous', [{ field: 'donorName', message: 'Required' }]);

  return issueReceipt(req, {
    series: 'DON',
    category: fund.kind,
    payerName,
    memberId,
    incomeKey: FUND_KINDS[fund.kind],
    fundId: fund.id,
    link: (tx, receiptId) =>
      tx.donation.create({
        data: { templeId, receiptId, fundId: fund.id, anonymous, donorPhone: anonymous ? null : req.body.donorPhone, donorAddress: anonymous ? null : req.body.donorAddress },
      }),
  });
}
