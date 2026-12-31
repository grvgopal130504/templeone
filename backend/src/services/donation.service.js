import { prisma } from '../config/db.js';
import { DEFAULT_FUNDS, FUND_KINDS } from '../constants/accounts.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { ZERO } from '../utils/money.js';
import { issueReceipt } from './receipt.service.js';
import { record } from './temple.service.js';

const fundView = (f) => ({ ...f, startDate: fromDate(f.startDate), endDate: fromDate(f.endDate) });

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
    return { ...fundView(f), received: t ? t._sum.credit.minus(t._sum.debit) : '0' };
  });
}

export function saveFund(req, id) {
  const templeId = req.temple.id;
  return prisma.$transaction(async (tx) => {
    const before = id ? await tx.donationFund.findFirst({ where: { id, templeId } }) : null;
    if (id && !before) throw notFoundError('Fund');
    const { startDate, endDate, ...rest } = req.body;
    const data = { ...rest, startDate: toDate(startDate), endDate: toDate(endDate) };
    const from = data.startDate === undefined ? before?.startDate : data.startDate;
    const to = data.endDate === undefined ? before?.endDate : data.endDate;
    if (from && to && to < from) throw new AppError(400, 'VALIDATION_ERROR', 'End date is before start date', [{ field: 'endDate', message: 'End date is before start date' }]);
    const after = id ? await tx.donationFund.update({ where: { id }, data }) : await tx.donationFund.create({ data: { ...data, templeId } });
    await record(tx, req, id ? 'fund.update' : 'fund.create', 'donation_fund', after.id, before, after);
    return fundView(after);
  });
}

/** Everyone who has given, built from receipts. Anonymous gifts are never listed. */
export async function listDonors(templeId) {
  const rows = await prisma.donation.findMany({
    where: { templeId, anonymous: false, receipt: { status: 'ISSUED' } },
    include: { receipt: { select: { payerName: true, memberId: true, amount: true, date: true } }, fund: { select: { name: true, nameTa: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const donors = new Map();
  for (const d of rows) {
    const key = d.receipt.memberId ?? `${d.receipt.payerName.trim().toLowerCase()}|${d.donorPhone ?? ''}`;
    const donor = donors.get(key) ?? { id: key, count: 0, amount: ZERO, last: '' };
    const date = fromDate(d.receipt.date);
    donor.memberId = d.receipt.memberId;
    donor.email = d.donorEmail ?? donor.email;
    // Only the last four characters leave the server, as on receipts.
    if (d.donorPan) donor.pan = `••••••${d.donorPan.slice(-4)}`;
    donor.funds = [...(donor.funds ?? []).filter((f) => f.name !== d.fund.name), d.fund];
    if (!donor.first || date < donor.first) donor.first = date;
    Object.assign(donor, { name: d.receipt.payerName, phone: d.donorPhone ?? donor.phone, address: d.donorAddress ?? donor.address, count: donor.count + 1, amount: donor.amount.plus(d.receipt.amount) });
    if (date > donor.last) donor.last = date;
    donors.set(key, donor);
  }
  const members = await prisma.member.findMany({ where: { templeId, id: { in: [...donors.values()].map((d) => d.memberId).filter(Boolean) } }, select: { id: true, memberCode: true, phone: true } });
  for (const donor of donors.values()) {
    const member = members.find((m) => m.id === donor.memberId);
    donor.memberCode = member?.memberCode ?? null;
    donor.phone ??= member?.phone ?? null;
  }
  return [...donors.values()].sort((a, b) => a.name.localeCompare(b.name));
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
        data: { templeId, receiptId, fundId: fund.id, anonymous, donorPhone: anonymous ? null : req.body.donorPhone, donorAddress: anonymous ? null : req.body.donorAddress, donorPan: anonymous ? null : req.body.donorPan, donorEmail: anonymous ? null : req.body.donorEmail },
      }),
  });
}
