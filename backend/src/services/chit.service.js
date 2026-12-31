import { randomInt, randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, sum, ZERO } from '../utils/money.js';
import { auctionFigures, commissionOf, instalmentOf, maxDiscountOf } from './chit.calc.js';
import { nextNumbers } from './member.service.js';
import { bankLedger, openYear, post, reverse, systemAccount } from './posting.service.js';
import { record } from './temple.service.js';

const fail = (message, code = 'INVALID_STATE', status = 409) => new AppError(status, code, message);
const invalid = (field, message) => new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }]);

/** Every change to a group holds its row, so two changes cannot interleave. */
async function lockGroup(tx, templeId, id) {
  await tx.$queryRaw`SELECT 1 FROM chit_groups WHERE id = ${id}::uuid AND temple_id = ${templeId}::uuid FOR UPDATE`;
  const group = await tx.chitGroup.findFirst({ where: { id, templeId } });
  if (!group) throw notFoundError('Chit group');
  return group;
}
const inGroup = (req, id, work) => prisma.$transaction(async (tx) => work(tx, await lockGroup(tx, req.temple.id, id)), { timeout: 20_000 });

/** Finds the group of an auction, ticket, payment or payout, then locks it. */
async function via(req, model, id, include, work) {
  const row = await prisma[model].findFirst({ where: { id, templeId: req.temple.id }, include });
  if (!row) throw notFoundError('Record');
  return inGroup(req, row.groupId ?? row.ticket.groupId, async (tx, group) =>
    work(tx, group, await tx[model].findFirst({ where: { id }, include })));
}

// ---- schemes and groups ----
const groupView = (g) => ({ ...g, startDate: fromDate(g.startDate), registrationDate: fromDate(g.registrationDate) });
export const listSchemes = (templeId) => prisma.chitScheme.findMany({ where: { templeId }, orderBy: { name: 'asc' } });

export async function createScheme(req) {
  const rules = req.body;
  if (!instalmentOf(rules).times(100).isInteger()) throw invalid('chitValue', 'The value must divide to whole paise');
  if (commissionOf(rules).greaterThan(maxDiscountOf(rules))) throw invalid('maxDiscountPercent', 'Cannot be below the commission');
  try {
    return await prisma.$transaction(async (tx) => {
      const scheme = await tx.chitScheme.create({ data: { ...rules, templeId: req.temple.id } });
      await record(tx, req, 'chit_scheme.create', 'chit_scheme', scheme.id, null, scheme);
      return scheme;
    });
  } catch (error) {
    throw error.code === 'P2002' ? fail('That name is already in use', 'CONFLICT') : error;
  }
}

export async function setSchemeActive(req, id) {
  const { count } = await prisma.chitScheme.updateMany({ where: { id, templeId: req.temple.id }, data: { isActive: req.body.isActive } });
  if (!count) throw notFoundError('Scheme');
  return prisma.chitScheme.findUnique({ where: { id } });
}

export async function listGroups(templeId) {
  const rows = await prisma.chitGroup.findMany({
    where: { templeId },
    include: { _count: { select: { members: true } }, auctions: { where: { status: 'CLOSED' }, select: { id: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(({ _count, auctions, ...g }) => ({ ...groupView(g), filled: _count.members, monthsDone: auctions.length }));
}

export async function createGroup(req) {
  const { schemeId, code, name, startDate, registrationDate, ...details } = req.body;
  try {
    return await prisma.$transaction(async (tx) => {
      const s = await tx.chitScheme.findFirst({ where: { id: schemeId, templeId: req.temple.id, isActive: true } });
      if (!s) throw invalid('schemeId', 'Choose an active scheme');
      const group = await tx.chitGroup.create({
        data: {
          ...details, registrationDate: toDate(registrationDate),
          templeId: req.temple.id, schemeId, code, name, startDate: toDate(startDate),
          chitValue: s.chitValue, tickets: s.tickets, commissionPercent: s.commissionPercent,
          maxDiscountPercent: s.maxDiscountPercent, dividendMethod: s.dividendMethod, roundingUnit: s.roundingUnit,
        },
      });
      await record(tx, req, 'chit_group.create', 'chit_group', group.id, null, group);
      return groupView(group);
    });
  } catch (error) {
    throw error.code === 'P2002' ? fail('That code is already in use', 'CONFLICT') : error;
  }
}

export const updateGroup = (req, id) =>
  inGroup(req, id, async (tx, group) => {
    if (group.status === 'CANCELLED') throw fail('A cancelled group cannot be changed');
    const { registrationDate, ...data } = req.body;
    const after = await tx.chitGroup.update({ where: { id }, data: { ...data, registrationDate: toDate(registrationDate) } });
    await record(tx, req, 'chit_group.update', 'chit_group', id, group, after);
    return groupView(after);
  });

/** Who receives the ticket holder's dues if something happens to them. Changes no money. */
export const setNominee = (req, ticketId) =>
  via(req, 'chitMember', ticketId, undefined, async (tx, _group, before) => {
    const after = await tx.chitMember.update({ where: { id: ticketId }, data: req.body });
    await record(tx, req, 'chit_member.nominee', 'chit_member', ticketId, before, after);
    return after;
  });

export const addTicket = (req, groupId) =>
  inGroup(req, groupId, async (tx, group) => {
    if (group.status !== 'FORMING') throw fail('The group has already started');
    const member = await tx.member.findFirst({ where: { id: req.body.memberId, templeId: req.temple.id, status: 'ACTIVE' } });
    if (!member) throw invalid('memberId', 'Choose an active member');
    const taken = await tx.chitMember.findMany({ where: { groupId }, select: { ticketNo: true } });
    if (taken.length >= group.tickets) throw fail('All tickets are filled');
    let ticketNo = 1;
    while (taken.some((t) => t.ticketNo === ticketNo)) ticketNo += 1;
    const ticket = await tx.chitMember.create({ data: { templeId: req.temple.id, groupId, ticketNo, memberId: member.id } });
    await record(tx, req, 'chit_member.create', 'chit_member', ticket.id, null, { ticketNo, memberId: member.id });
    return ticket;
  });

export const removeTicket = (req, ticketId) =>
  via(req, 'chitMember', ticketId, undefined, async (tx, group) => {
    if (group.status !== 'FORMING') throw fail('The group has already started');
    await tx.chitMember.delete({ where: { id: ticketId } });
    await record(tx, req, 'chit_member.delete', 'chit_member', ticketId, null, null);
  });

export const setGroupStatus = (req, id, status) =>
  inGroup(req, id, async (tx, group) => {
    if (group.status !== 'FORMING') throw fail('Only a group being formed can be changed');
    if (status === 'ACTIVE' && (await tx.chitMember.count({ where: { groupId: id } })) !== group.tickets) throw fail('Fill every ticket first');
    await tx.chitGroup.update({ where: { id }, data: { status } });
    await record(tx, req, `chit_group.${status.toLowerCase()}`, 'chit_group', id, { status: group.status }, { status });
    return { id, status };
  });

// ---- auctions ----
export const openAuction = (req, groupId) =>
  inGroup(req, groupId, async (tx, group) => {
    if (group.status !== 'ACTIVE') throw fail('The group is not running');
    const last = await tx.chitAuction.findFirst({ where: { groupId }, orderBy: { month: 'desc' } });
    if (last?.status === 'OPEN') throw fail('An auction is already open');
    const month = (last?.month ?? 0) + 1;
    if (month > group.tickets) throw fail('Every auction has been held');
    const { date } = req.body;
    if (date < fromDate(last?.date ?? group.startDate)) throw invalid('date', 'Date is too early');
    const auction = await tx.chitAuction.create({ data: { templeId: req.temple.id, groupId, month, date: toDate(date) } });
    await record(tx, req, 'chit_auction.open', 'chit_auction', auction.id, null, { month, date });
    return auction;
  });

export const placeBid = (req, auctionId) =>
  via(req, 'chitAuction', auctionId, undefined, async (tx, group, auction) => {
    if (auction.status !== 'OPEN') throw fail('The auction is closed');
    const { ticketId } = req.body;
    const discount = new Decimal(req.body.discount);
    const ticket = await tx.chitMember.findFirst({ where: { id: ticketId, groupId: group.id }, include: { wins: true } });
    if (!ticket) throw invalid('ticketId', 'Choose a ticket of this group');
    if (ticket.wins.length) throw fail('This ticket has already won');
    if (discount.lessThan(commissionOf(group)) || discount.greaterThan(maxDiscountOf(group))) {
      throw invalid('discount', `The discount must be from ${commissionOf(group)} to ${maxDiscountOf(group)}`);
    }
    await tx.chitBid.upsert({
      where: { auctionId_ticketId: { auctionId, ticketId } },
      create: { templeId: req.temple.id, auctionId, ticketId, discount },
      update: { discount },
    });
    await record(tx, req, 'chit_bid.save', 'chit_auction', auctionId, null, { ticketId, discount: req.body.discount });
  });

export const closeAuction = (req, auctionId) =>
  via(req, 'chitAuction', auctionId, { bids: true }, async (tx, group, auction) => {
    if (auction.status !== 'OPEN') throw fail('The auction is closed');
    const tickets = await tx.chitMember.findMany({ where: { groupId: group.id }, include: { wins: true }, orderBy: { ticketNo: 'asc' } });
    const eligible = tickets.filter((t) => !t.wins.length);
    const chosen = req.body.ticketId;
    let winnerId;
    let discount = commissionOf(group);
    let method = 'LAST';
    if (eligible.length === 1) winnerId = eligible[0].id;
    else if (auction.bids.length) {
      discount = auction.bids.reduce((max, b) => (b.discount.greaterThan(max) ? b.discount : max), ZERO);
      const top = auction.bids.filter((b) => b.discount.equals(discount)).map((b) => b.ticketId);
      if (top.length > 1 && !top.includes(chosen)) throw fail('Two tickets bid the same. Choose the winner', 'TIE');
      winnerId = top.length > 1 ? chosen : top[0];
      method = top.length > 1 ? 'TIE' : 'BID';
    } else {
      winnerId = eligible[randomInt(eligible.length)].id;
      method = 'LOT';
    }

    const figures = auctionFigures(group, discount);
    const date = fromDate(auction.date);
    const templeId = req.temple.id;
    const entry = await post(tx, req.temple, {
      date, type: 'CHIT_AUCTION', book: 'CHIT', narration: `${group.code} month ${auction.month} auction`,
      sourceType: 'chit_auction', sourceId: auctionId, createdBy: req.user.id,
      lines: [
        { accountId: await systemAccount(tx, templeId, 'CHIT_FUNDS'), fundId: group.id, debit: figures.prize.plus(figures.commission) },
        { accountId: await systemAccount(tx, templeId, 'CHIT_PRIZE'), fundId: group.id, credit: figures.prize },
        { accountId: await systemAccount(tx, templeId, 'CHIT_COMMISSION'), fundId: group.id, credit: figures.commission },
      ],
    });

    const gross = instalmentOf(group);
    const previous = group.dividendMethod === 'NEXT' && auction.month > 1
      ? await tx.chitContribution.findMany({ where: { templeId, month: auction.month - 1, ticket: { groupId: group.id } } })
      : [];
    await tx.chitContribution.createMany({
      data: tickets.map((t, i) => {
        const share = figures.shares[i];
        const dividend = group.dividendMethod === 'CURRENT' ? share : (previous.find((p) => p.ticketId === t.id)?.share ?? ZERO);
        return { templeId, ticketId: t.id, auctionId, month: auction.month, gross, share, dividend, net: gross.minus(dividend) };
      }),
    });
    await tx.chitAuction.update({
      where: { id: auctionId },
      data: {
        status: 'CLOSED', winnerId, method, discount: figures.discount, commission: figures.commission, prize: figures.prize,
        closedBy: req.user.id, journalEntryId: entry.id,
      },
    });
    await record(tx, req, 'chit_auction.close', 'chit_auction', auctionId, null, { winnerId, method, discount: figures.discount, prize: figures.prize });
    return { winnerId, method, prize: figures.prize };
  });

/** Only the latest auction, and only before any money has moved against it. */
export const reverseAuction = (req, auctionId) =>
  via(req, 'chitAuction', auctionId, { dues: true }, async (tx, group, auction) => {
    if (auction.status !== 'CLOSED') throw fail('The auction is not closed');
    if (await tx.chitAuction.count({ where: { groupId: group.id, month: { gt: auction.month } } })) throw fail('Only the latest auction can be reversed');
    if (auction.dues.some((d) => !d.paid.isZero())) throw fail('Reverse the instalments paid for this month first');
    if (await tx.chitPayout.count({ where: { auctionId, status: 'PAID' } })) throw fail('Reverse the prize payment first');
    await reverse(tx, req.temple, auction.journalEntryId, { narration: `Reversed ${group.code} month ${auction.month}: ${req.body.reason}`, userId: req.user.id });
    await tx.chitContribution.deleteMany({ where: { auctionId } });
    await tx.chitAuction.update({
      where: { id: auctionId },
      data: { status: 'OPEN', winnerId: null, method: null, discount: null, commission: null, prize: null, closedBy: null, journalEntryId: null },
    });
    await record(tx, req, 'chit_auction.reverse', 'chit_auction', auctionId, auction, { reason: req.body.reason });
  });

// ---- instalments ----
const paymentView = (p) => ({ ...p, date: fromDate(p.date), idempotencyKey: undefined, allocations: undefined });

async function moneyAccount(tx, req) {
  const { method, reference, bankAccountId } = req.body;
  if (method === 'CASH') return { accountId: await systemAccount(tx, req.temple.id, 'CHIT_CASH'), reference: null, bankAccountId: null };
  if (!reference) throw invalid('reference', 'Enter the transaction reference');
  return { accountId: await bankLedger(tx, req.temple.id, bankAccountId, 'CHIT'), reference, bankAccountId };
}

export const collect = (req, ticketId) =>
  via(req, 'chitMember', ticketId, undefined, async (tx, group) => {
    const templeId = req.temple.id;
    const { date, amount, method, idempotencyKey } = req.body;
    const earlier = await tx.chitPayment.findUnique({ where: { templeId_idempotencyKey: { templeId, idempotencyKey } } });
    if (earlier) {
      if (earlier.ticketId !== ticketId || !earlier.amount.equals(amount)) throw fail('This request key was already used', 'IDEMPOTENCY_CONFLICT');
      return { ...paymentView(earlier), replayed: true };
    }
    const dues = await tx.chitContribution.findMany({ where: { ticketId }, orderBy: { month: 'asc' } });
    let left = new Decimal(amount);
    if (left.greaterThan(sum(dues.map((d) => d.net.minus(d.paid))))) throw fail('This is more than the amount owed', 'OVERPAYMENT');
    // Oldest month first.
    const allocations = [];
    for (const due of dues) {
      const part = Decimal.min(left, due.net.minus(due.paid));
      if (part.isZero()) continue;
      await tx.chitContribution.update({ where: { id: due.id }, data: { paid: { increment: part } } });
      allocations.push({ dueId: due.id, amount: part.toString() });
      left = left.minus(part);
    }
    const id = randomUUID();
    const money = await moneyAccount(tx, req);
    const year = await openYear(tx, req.temple, date);
    const receiptNo = `${req.temple.code}/${year.label}/CHIT/${String(await nextNumbers(tx, templeId, `CHIT-${year.label}`)).padStart(6, '0')}`;
    const entry = await post(tx, req.temple, {
      date, type: 'CHIT_INSTALMENT', book: 'CHIT', narration: `Receipt ${receiptNo}`, sourceType: 'chit_payment', sourceId: id, createdBy: req.user.id,
      lines: [
        { accountId: money.accountId, fundId: group.id, debit: amount },
        { accountId: await systemAccount(tx, templeId, 'CHIT_FUNDS'), fundId: group.id, credit: amount },
      ],
    });
    const payment = await tx.chitPayment.create({
      data: {
        id, templeId, ticketId, receiptNo, date: toDate(date), amount, method, reference: money.reference, bankAccountId: money.bankAccountId,
        allocations, collectedBy: req.user.id, journalEntryId: entry.id, idempotencyKey,
      },
    });
    await record(tx, req, 'chit_payment.create', 'chit_payment', id, null, { receiptNo, amount, method });
    return paymentView(payment);
  });

export const reversePayment = (req, id) =>
  via(req, 'chitPayment', id, { ticket: true }, async (tx, group, payment) => {
    if (payment.status !== 'PAID') throw fail('Already reversed');
    if (await tx.chitPayout.count({ where: { ticket: { groupId: group.id }, kind: 'SETTLEMENT', status: 'PAID' } })) throw fail('Reverse the settlement first');
    for (const a of payment.allocations) await tx.chitContribution.update({ where: { id: a.dueId }, data: { paid: { decrement: a.amount } } });
    await reverse(tx, req.temple, payment.journalEntryId, { narration: `Reversed ${payment.receiptNo}: ${req.body.reason}`, userId: req.user.id });
    await tx.chitPayment.update({ where: { id }, data: { status: 'REVERSED', reverseReason: req.body.reason } });
    await record(tx, req, 'chit_payment.reverse', 'chit_payment', id, { status: 'PAID' }, { reason: req.body.reason });
  });

// ---- payouts ----
async function payOut(tx, req, group, { ticketId, auctionId, kind, amount, guarantor, debitKey }) {
  const templeId = req.temple.id;
  const { date, method } = req.body;
  const id = randomUUID();
  const money = await moneyAccount(tx, req);
  const year = await openYear(tx, req.temple, date);
  const voucherNo = `${req.temple.code}/${year.label}/CHITPAY/${String(await nextNumbers(tx, templeId, `CHITPAY-${year.label}`)).padStart(6, '0')}`;
  const entry = await post(tx, req.temple, {
    date, type: `CHIT_${kind}`, book: 'CHIT', narration: `Voucher ${voucherNo}`, sourceType: 'chit_payout', sourceId: id, createdBy: req.user.id,
    lines: [
      { accountId: await systemAccount(tx, templeId, debitKey), fundId: group.id, debit: amount },
      { accountId: money.accountId, fundId: group.id, credit: amount },
    ],
  });
  await tx.chitPayout.create({
    data: {
      id, templeId, ticketId, auctionId, kind, voucherNo, guarantor, date: toDate(date), amount, method,
      reference: money.reference, bankAccountId: money.bankAccountId, paidBy: req.user.id, journalEntryId: entry.id,
    },
  });
  await record(tx, req, 'chit_payout.create', 'chit_payout', id, null, { voucherNo, amount, kind });
  return { id, voucherNo, amount };
}

export const payPrize = (req, auctionId) =>
  via(req, 'chitAuction', auctionId, undefined, async (tx, group, auction) => {
    if (auction.status !== 'CLOSED') throw fail('The auction is not closed');
    if (auction.closedBy === req.user.id) throw fail('You cannot pay a prize for an auction you closed', 'SAME_PERSON', 403);
    if (await tx.chitPayout.count({ where: { auctionId, status: 'PAID' } })) throw fail('The prize is already paid');
    if (req.body.date < fromDate(auction.date)) throw invalid('date', 'Before the auction date');
    const dues = await tx.chitContribution.findMany({ where: { ticketId: auction.winnerId } });
    if (dues.some((d) => d.paid.lessThan(d.net))) throw fail('The winner has unpaid instalments', 'DUES_PENDING');
    return payOut(tx, req, group, {
      ticketId: auction.winnerId, auctionId, kind: 'PRIZE', amount: auction.prize, guarantor: req.body.guarantor, debitKey: 'CHIT_PRIZE',
    });
  });

/** What is left of each ticket's dividends after those taken off instalments. */
const credit = (dues) => sum(dues.map((d) => d.share)).minus(sum(dues.map((d) => d.dividend)));

async function finishIfDone(tx, group) {
  const [closed, prizes] = await Promise.all([
    tx.chitAuction.count({ where: { groupId: group.id, status: 'CLOSED' } }),
    tx.chitPayout.count({ where: { ticket: { groupId: group.id }, kind: 'PRIZE', status: 'PAID' } }),
  ]);
  const dues = await tx.chitContribution.findMany({ where: { ticket: { groupId: group.id } } });
  if (closed !== group.tickets || prizes !== group.tickets || dues.some((d) => d.paid.lessThan(d.net))) return null;
  return dues;
}

/** Ends the chit: checks everything is paid, then pays out any remaining dividends. */
export const settle = (req, groupId) =>
  inGroup(req, groupId, async (tx, group) => {
    if (group.status !== 'ACTIVE') throw fail('The group is not running');
    const dues = await finishIfDone(tx, group);
    if (!dues) throw fail('Hold every auction, collect every instalment and pay every prize first', 'DUES_PENDING');
    const tickets = await tx.chitMember.findMany({ where: { groupId } });
    let paid = ZERO;
    for (const t of tickets) {
      const amount = credit(dues.filter((d) => d.ticketId === t.id));
      if (amount.isZero()) continue;
      // After one settlement payout is reversed, the others stay paid.
      if (await tx.chitPayout.count({ where: { ticketId: t.id, kind: 'SETTLEMENT', status: 'PAID' } })) continue;
      await payOut(tx, req, group, { ticketId: t.id, kind: 'SETTLEMENT', amount, debitKey: 'CHIT_FUNDS' });
      paid = paid.plus(amount);
    }
    await tx.chitGroup.update({ where: { id: groupId }, data: { status: 'COMPLETED' } });
    await record(tx, req, 'chit_group.completed', 'chit_group', groupId, null, { settled: paid });
    return { settled: paid };
  });

export const reversePayout = (req, id) =>
  via(req, 'chitPayout', id, { ticket: true }, async (tx, group, payout) => {
    if (payout.status !== 'PAID') throw fail('Already reversed');
    await reverse(tx, req.temple, payout.journalEntryId, { narration: `Reversed ${payout.voucherNo}: ${req.body.reason}`, userId: req.user.id });
    await tx.chitPayout.update({ where: { id }, data: { status: 'REVERSED', reverseReason: req.body.reason } });
    if (group.status === 'COMPLETED') await tx.chitGroup.update({ where: { id: group.id }, data: { status: 'ACTIVE' } });
    await record(tx, req, 'chit_payout.reverse', 'chit_payout', id, { status: 'PAID' }, { reason: req.body.reason });
  });

// ---- reading ----
export async function getGroup(temple, id) {
  const group = await prisma.chitGroup.findFirst({
    where: { id, templeId: temple.id },
    include: {
      members: {
        orderBy: { ticketNo: 'asc' },
        include: { member: { select: { name: true, memberCode: true } }, dues: true, payments: true, payouts: true, wins: { select: { month: true } } },
      },
      auctions: { orderBy: { month: 'asc' }, include: { bids: { orderBy: { discount: 'desc' } } } },
    },
  });
  if (!group) throw notFoundError('Chit group');
  const { members, auctions, ...g } = group;
  const tickets = members.map((t) => {
    const net = sum(t.dues.map((d) => d.net));
    const paid = sum(t.dues.map((d) => d.paid));
    return {
      id: t.id, ticketNo: t.ticketNo, memberId: t.memberId, name: t.member.name, memberCode: t.member.memberCode,
      nomineeName: t.nomineeName, nomineeRelation: t.nomineeRelation, nomineePhone: t.nomineePhone,
      wonMonth: t.wins[0]?.month ?? null, due: net, paid, outstanding: net.minus(paid),
      dividends: sum(t.dues.map((d) => d.share)), toSettle: credit(t.dues),
    };
  });
  const ticketNo = new Map(tickets.map((t) => [t.id, t.ticketNo]));
  const flat = (key) => members.flatMap((t) => t[key].map((row) => ({ ...paymentView(row), ticketNo: t.ticketNo, name: t.member.name })));
  return {
    ...groupView(g),
    instalment: instalmentOf(g),
    commission: commissionOf(g),
    maxDiscount: maxDiscountOf(g),
    members: tickets,
    auctions: auctions.map((a) => ({
      ...a, date: fromDate(a.date), winnerTicketNo: ticketNo.get(a.winnerId) ?? null,
      bids: a.bids.map((b) => ({ ticketId: b.ticketId, ticketNo: ticketNo.get(b.ticketId), discount: b.discount })),
      prizePaid: members.some((t) => t.payouts.some((p) => p.auctionId === a.id && p.status === 'PAID')),
    })),
    payments: flat('payments'),
    payouts: flat('payouts'),
  };
}

export async function findPayment(temple, id) {
  const p = await prisma.chitPayment.findFirst({ where: { id, templeId: temple.id }, include: { ticket: { include: { member: true, group: true } } } });
  if (!p) throw notFoundError('Receipt');
  return p;
}
