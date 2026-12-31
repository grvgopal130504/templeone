import { prisma } from '../config/db.js';
import { fromDate, toDate } from '../utils/data.js';
import { Decimal, sum, today, ZERO } from '../utils/money.js';
import { totals as festivalTotals } from './festival.service.js';
import { listSubscriptions } from './sandha.service.js';
import { getBudget } from './budget.service.js';
import { listDonors } from './donation.service.js';
import { yearFor } from './posting.service.js';

const col = (key, label, labelTa, money = false) => ({ key, label, labelTa, money });
const dateCol = (key, label, labelTa) => ({ ...col(key, label, labelTa), isDate: true });
const PHONE = col('phone', 'Phone', 'தொலைபேசி');
const REFERENCE = col('reference', 'Reference', 'குறிப்பு எண்');
const DATE = col('date', 'Date', 'தேதி');
const AMOUNT = col('amount', 'Amount', 'தொகை', true);
const NAME = col('name', 'Name', 'பெயர்');
const RECEIPT = col('receiptNo', 'Receipt no', 'ரசீது எண்');
const STATUS = col('status', 'Status', 'நிலை');

const monthStart = () => `${today().slice(0, 7)}-01`;
const range = (q, from = monthStart()) => ({ gte: toDate(q.from ?? from), lte: toDate(q.to ?? today()) });
const receipts = (temple, where) =>
  prisma.receipt.findMany({ where: { templeId: temple.id, status: 'ISSUED', ...where }, orderBy: [{ date: 'asc' }, { receiptNo: 'asc' }], take: 10000 });
const withTotal = (rows, ...keys) => Object.fromEntries(keys.map((k) => [k, sum(rows.map((r) => r[k]))]));
const lastYear = () => `${Number(today().slice(0, 4)) - 1}${today().slice(4)}`;

const words = (v) => (v ? v.charAt(0) + v.slice(1).toLowerCase().replaceAll('_', ' ') : v);

/** Receipts added up per day, month or financial year. */
const collections = (periodOf, from) => async (temple, q) => {
  const rows = await receipts(temple, { date: range(q, from()) });
  const groups = new Map();
  for (const r of rows) {
    const period = periodOf(fromDate(r.date), temple);
    const g = groups.get(period) ?? { period, count: 0, cash: ZERO, other: ZERO, amount: ZERO };
    g.count += 1;
    g[r.method === 'CASH' ? 'cash' : 'other'] = g[r.method === 'CASH' ? 'cash' : 'other'].plus(r.amount);
    g.amount = g.amount.plus(r.amount);
    groups.set(period, g);
  }
  const out = [...groups.values()];
  return {
    columns: [col('period', 'Period', 'காலம்'), col('count', 'Receipts', 'ரசீதுகள்'), col('cash', 'Cash', 'ரொக்கம்', true), col('other', 'Bank and online', 'வங்கி, இணையம்', true), AMOUNT],
    rows: out,
    totals: { count: out.reduce((n, r) => n + r.count, 0), ...withTotal(out, 'cash', 'other', 'amount') },
  };
};

async function memberHistory(temple, q) {
  const member = q.memberId ? await prisma.member.findFirst({ where: { id: q.memberId, templeId: temple.id } }) : null;
  // Family Sandha counts for every member of the family, as on the member's page.
  const link = member && (await prisma.familyMember.findFirst({ where: { memberId: member.id } }));
  const rows = member ? await receipts(temple, { OR: [{ memberId: member.id }, ...(link ? [{ sandha: { familyId: link.familyId } }] : [])] }) : [];
  return {
    columns: [DATE, RECEIPT, col('category', 'Towards', 'வகை'), col('method', 'Method', 'முறை'), REFERENCE, AMOUNT],
    rows: rows.map((r) => ({ date: fromDate(r.date), receiptNo: r.receiptNo, category: words(r.category), method: words(r.method), reference: r.reference, amount: r.amount })),
    totals: withTotal(rows, 'amount'),
    subtitle: member?.name,
  };
}

async function pendingSandha(temple) {
  const rows = await listSubscriptions({ temple }, { pendingOnly: true });
  const ids = (key) => rows.map((r) => r[key]).filter(Boolean);
  const pick = { select: { id: true, phone: true } };
  const [members, families, users] = await Promise.all([
    prisma.member.findMany({ where: { templeId: temple.id, id: { in: ids('memberId') } }, ...pick }),
    prisma.family.findMany({ where: { templeId: temple.id, id: { in: ids('familyId') } }, ...pick }),
    prisma.user.findMany({ where: { id: { in: ids('collectorId') } }, select: { id: true, fullName: true } }),
  ]);
  const phoneOf = (r) => [...members, ...families].find((p) => p.id === (r.memberId ?? r.familyId))?.phone;
  return {
    columns: [col('payerCode', 'Code', 'குறியீடு'), NAME, PHONE, col('collector', 'Collector', 'வசூலிப்பவர்'), col('day', 'Collection day', 'வசூல் நாள்'), col('plan', 'Plan', 'திட்டம்'), col('paid', 'Paid', 'செலுத்தியது', true), col('due', 'Due', 'நிலுவை', true)],
    rows: rows.map((r) => ({ payerCode: r.payerCode, phone: phoneOf(r), collector: users.find((u) => u.id === r.collectorId)?.fullName, day: r.collectionDay, name: r.payerName, plan: r.name, paid: r.paid, due: r.due })),
    totals: withTotal(rows, 'paid', 'due'),
  };
}

async function donations(temple, q) {
  const rows = await prisma.receipt.findMany({
    where: { templeId: temple.id, status: 'ISSUED', series: 'DON', date: range(q) },
    include: { donation: { include: { fund: true } } },
    orderBy: [{ date: 'asc' }, { receiptNo: 'asc' }],
    take: 10000,
  });
  return {
    columns: [DATE, RECEIPT, NAME, PHONE, col('inNameOf', 'In the name of', 'யார் பெயரில்'), col('category', 'Fund', 'நிதி'), col('method', 'Method', 'முறை'), REFERENCE, AMOUNT],
    rows: rows.map((r) => ({ date: fromDate(r.date), receiptNo: r.receiptNo, name: r.payerName, phone: r.donation?.donorPhone, inNameOf: r.inNameOf, category: r.donation?.fund.name, method: words(r.method), reference: r.reference, amount: r.amount })),
    totals: withTotal(rows, 'amount'),
  };
}

const approved = (temple, q) =>
  prisma.expense.findMany({
    where: { templeId: temple.id, status: { in: ['APPROVED', 'PAID'] }, date: range(q) },
    include: { category: true, vendor: true },
    orderBy: [{ date: 'asc' }, { refNo: 'asc' }],
    take: 10000,
  });

async function expenses(temple, q) {
  const rows = await approved(temple, q);
  return {
    columns: [DATE, col('refNo', 'Ref', 'எண்'), col('category', 'Category', 'வகை'), NAME, col('description', 'Description', 'விவரம்'), dateCol('dueDate', 'Due date', 'செலுத்த வேண்டிய நாள்'), STATUS, AMOUNT],
    rows: rows.map((r) => ({ date: fromDate(r.date), refNo: r.refNo, category: r.category.name, name: r.payeeName, description: r.description, dueDate: fromDate(r.dueDate), status: r.status, amount: r.amount })),
    totals: withTotal(rows, 'amount'),
  };
}

async function vendors(temple, q) {
  const [list, rows] = await Promise.all([prisma.vendor.findMany({ where: { templeId: temple.id }, orderBy: { name: 'asc' } }), approved(temple, q)]);
  const out = list.map((v) => {
    const mine = rows.filter((r) => r.vendorId === v.id);
    return {
      name: v.name, contact: v.contactPerson, service: v.serviceType, phone: v.phone, gstin: v.gstin, count: mine.length,
      paid: sum(mine.map((r) => r.paidAmount)),
      unpaid: sum(mine.map((r) => r.amount.minus(r.paidAmount))),
    };
  });
  return {
    columns: [NAME, col('contact', 'Contact person', 'தொடர்பு நபர்'), col('service', 'Service', 'சேவை'), PHONE, col('gstin', 'GSTIN', 'GSTIN'), col('count', 'Bills', 'பட்டியல்கள்'), col('paid', 'Paid', 'செலுத்தியது', true), col('unpaid', 'Unpaid', 'நிலுவை', true)],
    rows: out,
    totals: withTotal(out, 'paid', 'unpaid'),
  };
}

async function festivals(temple) {
  const list = await prisma.festival.findMany({ where: { templeId: temple.id }, orderBy: { startDate: 'desc' } });
  const totals = await festivalTotals(temple.id, list.map((f) => f.id));
  const rows = list.map((f) => ({ date: fromDate(f.startDate), name: f.name, venue: f.venue, coordinator: f.coordinatorName, status: f.status, ...totals.get(f.id) }));
  return {
    columns: [DATE, NAME, col('venue', 'Venue', 'இடம்'), col('coordinator', 'Coordinator', 'ஒருங்கிணைப்பாளர்'), STATUS, col('income', 'Income', 'வருமானம்', true), col('expense', 'Spending', 'செலவு', true), col('balance', 'Balance', 'மீதி', true)],
    rows,
    totals: withTotal(rows, 'income', 'expense', 'balance'),
  };
}

/** Chit money is reported on its own and never added to temple income. */
export async function chitGroups(templeId) {
  const groups = await prisma.chitGroup.findMany({ where: { templeId }, orderBy: { createdAt: 'asc' } });
  const [dues, payouts] = await Promise.all([
    prisma.chitContribution.findMany({ where: { templeId }, select: { net: true, paid: true, auction: { select: { groupId: true } } } }),
    prisma.chitPayout.findMany({ where: { templeId, status: 'PAID' }, select: { amount: true, ticket: { select: { groupId: true } } } }),
  ]);
  return groups.map((g) => {
    const mine = dues.filter((d) => d.auction.groupId === g.id);
    return {
      code: g.code, name: g.name, foreman: g.foremanName, registration: g.registrationNumber, status: g.status,
      billed: sum(mine.map((d) => d.net)),
      collected: sum(mine.map((d) => d.paid)),
      outstanding: sum(mine.map((d) => d.net.minus(d.paid))),
      paidOut: sum(payouts.filter((p) => p.ticket.groupId === g.id).map((p) => new Decimal(p.amount))),
    };
  });
}

async function chit(temple) {
  const rows = await chitGroups(temple.id);
  return {
    columns: [col('code', 'Code', 'குறியீடு'), NAME, col('foreman', 'Foreman', 'பொறுப்பாளர்'), col('registration', 'Registration no', 'பதிவு எண்'), STATUS, col('billed', 'Billed', 'கேட்புத் தொகை', true), col('collected', 'Collected', 'வசூல்', true), col('outstanding', 'Outstanding', 'நிலுவை', true), col('paidOut', 'Paid to members', 'உறுப்பினர்க்கு', true)],
    rows,
    totals: withTotal(rows, 'billed', 'collected', 'outstanding', 'paidOut'),
  };
}

async function budget(temple) {
  const view = await getBudget(temple);
  const rows = view.lines.map((l) => ({ category: l.name, lastYear: l.lastYear, budget: l.budgeted, actual: l.actual, remaining: l.remaining, note: l.note }));
  return {
    columns: [col('category', 'Category', 'வகை'), col('lastYear', 'Spent last year', 'கடந்த ஆண்டு செலவு', true), col('budget', 'Budget', 'ஒதுக்கீடு', true), col('actual', 'Spent', 'செலவு', true), col('remaining', 'Remaining', 'மீதி', true), col('note', 'Note', 'குறிப்பு')],
    rows,
    totals: withTotal(rows, 'lastYear', 'budget', 'actual', 'remaining'),
    subtitle: view.year.label,
  };
}

async function festivalStatement(temple, q) {
  const festival = q.festivalId ? await prisma.festival.findFirst({ where: { id: q.festivalId, templeId: temple.id } }) : null;
  const [income, spending] = festival
    ? await Promise.all([
      receipts(temple, { festivalId: festival.id }),
      prisma.expense.findMany({ where: { templeId: temple.id, festivalId: festival.id, status: { in: ['APPROVED', 'PAID'] } }, orderBy: { date: 'asc' } }),
    ])
    : [[], []];
  const rows = [
    ...income.map((r) => ({ group: 'Income', date: fromDate(r.date), refNo: r.receiptNo, name: r.payerName, income: r.amount, expense: ZERO })),
    ...spending.map((r) => ({ group: 'Spending', date: fromDate(r.date), refNo: r.refNo, name: r.payeeName, income: ZERO, expense: r.amount })),
  ];
  const totals = withTotal(rows, 'income', 'expense');
  return {
    columns: [col('group', 'Section', 'பிரிவு'), DATE, col('refNo', 'Ref', 'எண்'), NAME, col('income', 'Income', 'வருமானம்', true), col('expense', 'Spending', 'செலவு', true)],
    rows,
    totals,
    subtitle: festival && `${festival.name} · balance ${totals.income.minus(totals.expense).toFixed(2)}`,
  };
}

async function donors(temple) {
  const rows = await listDonors(temple.id);
  return {
    columns: [NAME, col('memberCode', 'Member code', 'உறுப்பினர் எண்'), PHONE, col('email', 'Email', 'மின்னஞ்சல்'), col('address', 'Address', 'முகவரி'), col('count', 'Gifts', 'நன்கொடைகள்'), dateCol('last', 'Last gift', 'கடைசி'), col('amount', 'Total', 'மொத்தம்', true)],
    rows,
    totals: withTotal(rows, 'amount'),
  };
}

async function audit(temple, q) {
  const from = new Date(`${q.from ?? monthStart()}T00:00:00+05:30`);
  const to = new Date(`${q.to ?? today()}T23:59:59.999+05:30`);
  const rows = await prisma.auditLog.findMany({ where: { templeId: temple.id, createdAt: { gte: from, lte: to } }, orderBy: { createdAt: 'desc' }, take: 5000 });
  const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.actorId).filter(Boolean) } }, select: { id: true, fullName: true } });
  return {
    columns: [col('at', 'When', 'நேரம்'), col('name', 'Who', 'யார்'), col('action', 'Action', 'செயல்'), col('entity', 'Record', 'பதிவு'), col('ip', 'IP address', 'IP முகவரி')],
    rows: rows.map((r) => ({
      at: r.createdAt.toLocaleString('en-GB', { timeZone: 'Asia/Kolkata' }), name: users.find((u) => u.id === r.actorId)?.fullName,
      action: r.action, entity: r.entity, ip: r.ipAddress,
    })),
    totals: {},
  };
}

const report = (permission, title, titleTa, params, run) => ({ permission, title: [title, titleTa], params, run });
const DATES = ['from', 'to'];
const all = 'collection:read_all';

export const MORE_REPORTS = {
  'daily-collection': report(all, 'Daily collection', 'தினசரி வசூல்', DATES, collections((d) => d, monthStart)),
  'monthly-collection': report(all, 'Monthly collection', 'மாதாந்திர வசூல்', DATES, collections((d) => d.slice(0, 7), lastYear)),
  'annual-collection': report(all, 'Annual collection', 'ஆண்டு வசூல்', DATES, collections((d, temple) => yearFor(temple.fyStartMonth, d).label, () => '2000-01-01')),
  'member-history': report(all, 'Member payment history', 'உறுப்பினர் செலுத்திய விவரம்', ['memberId'], memberHistory),
  'pending-sandha': report(all, 'Pending Sandha', 'நிலுவைச் சந்தா', [], pendingSandha),
  donations: report(all, 'Donations', 'நன்கொடைகள்', DATES, donations),
  expenses: report('expense:read', 'Expenses', 'செலவுகள்', DATES, expenses),
  vendors: report('expense:read', 'Vendors', 'விற்பனையாளர்கள்', DATES, vendors),
  festivals: report('festival:read', 'Festivals', 'திருவிழாக்கள்', [], festivals),
  chit: report('chit:read', 'Chit groups', 'சீட்டுக் குழுக்கள்', [], chit),
  budget: report('budget:read', 'Budget against actual', 'வரவுசெலவு ஒப்பீடு', [], budget),
  'festival-statement': report(all, 'Festival statement', 'திருவிழாக் கணக்கு', ['festivalId'], festivalStatement),
  donors: report(all, 'Donors', 'நன்கொடையாளர்கள்', [], donors),
  audit: report('audit:read', 'Audit trail', 'தணிக்கைப் பதிவு', DATES, audit),
};
