import { randomUUID } from 'node:crypto';
import { prisma } from '../config/db.js';
import { DEFAULT_EXPENSE_CATEGORIES } from '../constants/accounts.js';
import { AppError } from '../utils/http.js';
import { fromDate, notFoundError, toDate } from '../utils/data.js';
import { Decimal, ZERO } from '../utils/money.js';
import { removeFile, storeFile } from '../utils/files.js';
import { budgetForCategory } from './budget.service.js';
import { festivalLink, assertNotSettled } from './festival.link.js';
import { nextNumbers } from './member.service.js';
import { bankLedger, categoryAccount, openYear, post, reverse, systemAccount } from './posting.service.js';
import { record } from './temple.service.js';

const wrongState = (message) => new AppError(409, 'INVALID_STATE', message);
const duplicate = (error, code, message) => (error.code === 'P2002' ? new AppError(409, code, message) : error);

// ---- categories and vendors ----
export async function listCategories(templeId) {
  if (!(await prisma.expenseCategory.count({ where: { templeId } }))) {
    await prisma.expenseCategory.createMany({ data: DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, templeId })), skipDuplicates: true });
  }
  return prisma.expenseCategory.findMany({ where: { templeId }, orderBy: { name: 'asc' } });
}

const lastFour = (value) => (value ? `••••••${value.slice(-4)}` : value);
/** Bank account and PAN in full only for those who maintain vendors. */
const maskVendor = (v) => ({ ...v, accountNumber: lastFour(v.accountNumber), pan: lastFour(v.pan) });

export async function listVendors(templeId, full = false) {
  const [vendors, owed] = await Promise.all([
    prisma.vendor.findMany({ where: { templeId }, orderBy: { name: 'asc' } }),
    prisma.expense.groupBy({ by: ['vendorId'], where: { templeId, status: 'APPROVED' }, _sum: { amount: true, paidAmount: true } }),
  ]);
  return vendors.map((v) => {
    const s = owed.find((x) => x.vendorId === v.id)?._sum;
    return { ...(full ? v : maskVendor(v)), outstanding: s ? s.amount.minus(s.paidAmount) : '0' };
  });
}

/** Create or update a vendor or an expense category. */
export async function saveLookup(req, model, id) {
  const templeId = req.temple.id;
  const entity = model === 'vendor' ? 'vendor' : 'expense_category';
  try {
    return await prisma.$transaction(async (tx) => {
      const before = id ? await tx[model].findFirst({ where: { id, templeId } }) : null;
      if (id && !before) throw notFoundError(model === 'vendor' ? 'Vendor' : 'Category');
      const after = id ? await tx[model].update({ where: { id }, data: req.body }) : await tx[model].create({ data: { ...req.body, templeId } });
      if (model === 'vendor' && after.accountNumber && !after.ifsc) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Enter the IFSC code of the account', [{ field: 'ifsc', message: 'Required' }]);
      }
      // The category's ledger account carries the same name.
      if (id && model === 'expenseCategory') {
        await tx.account.updateMany({ where: { templeId, systemKey: `EXP:${id}` }, data: { name: after.name, nameTa: after.nameTa } });
      }
      await record(tx, req, `${entity}.${id ? 'update' : 'create'}`, entity, after.id, before && model === 'vendor' ? maskVendor(before) : before, model === 'vendor' ? maskVendor(after) : after);
      return after;
    });
  } catch (error) {
    throw duplicate(error, 'CONFLICT', 'That name is already in use');
  }
}

// ---- expenses ----
const include = {
  category: { select: { name: true, nameTa: true } },
  vendor: { select: { name: true } },
};
const view = (e) => ({ ...e, date: fromDate(e.date), dueDate: fromDate(e.dueDate), balance: ['APPROVED', 'PAID'].includes(e.status) ? e.amount.minus(e.paidAmount) : ZERO });

async function find(req, id, db = prisma) {
  const expense = await db.expense.findFirst({ where: { id, templeId: req.temple.id }, include });
  if (!expense) throw notFoundError('Expense');
  return expense;
}

export async function listExpenses(req, { q, status, categoryId, vendorId, from, to, page, pageSize }) {
  const where = {
    templeId: req.temple.id,
    status, categoryId, vendorId,
    date: from || to ? { gte: toDate(from), lte: toDate(to) } : undefined,
    OR: q ? ['refNo', 'payeeName', 'description', 'billNumber', 'requestedBy'].map((f) => ({ [f]: { contains: q, mode: 'insensitive' } })) : undefined,
  };
  const [rows, total, spent, owed] = await Promise.all([
    prisma.expense.findMany({ where, include, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.expense.count({ where }),
    prisma.expense.aggregate({ where: { AND: [where, { status: { in: ['APPROVED', 'PAID'] } }] }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { AND: [where, { status: 'APPROVED' }] }, _sum: { amount: true, paidAmount: true } }),
  ]);
  const outstanding = owed._sum.amount ? owed._sum.amount.minus(owed._sum.paidAmount) : '0';
  return { data: rows.map(view), meta: { page, pageSize, total, sum: spent._sum.amount ?? '0', outstanding } };
}

export async function getExpense(req, id) {
  const expense = await find(req, id);
  const [approvals, payments, attachments, budget] = await Promise.all([
    prisma.expenseApproval.findMany({ where: { expenseId: id }, orderBy: { createdAt: 'asc' } }),
    prisma.payment.findMany({ where: { expenseId: id }, orderBy: { createdAt: 'asc' } }),
    prisma.attachment.findMany({ where: { templeId: req.temple.id, entity: 'EXPENSE_BILL', recordId: id }, select: { id: true, originalName: true } }),
    budgetForCategory(req.temple, fromDate(expense.date), expense.categoryId),
  ]);
  const ids = [expense.createdBy, expense.approvedBy, ...approvals.map((a) => a.userId), ...payments.map((p) => p.paidBy)].filter(Boolean);
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } });
  return {
    ...view(expense),
    approvals,
    payments: payments.map((p) => ({ ...p, date: fromDate(p.date), idempotencyKey: undefined })),
    attachments,
    budget,
    names: Object.fromEntries(users.map((u) => [u.id, u.fullName])),
    // The API refuses anyway; this lets the screen not offer it.
    approvedByMe: expense.approvedBy === req.user.id,
    ownWork: [expense.createdBy, expense.editedBy, expense.submittedBy].includes(req.user.id),
  };
}

/** Checks the category and vendor belong to this temple and fills the payee name. */
async function details(tx, templeId, body) {
  const category = await tx.expenseCategory.findFirst({ where: { id: body.categoryId, templeId, isActive: true } });
  if (!category) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a category', [{ field: 'categoryId', message: 'Required' }]);
  let vendor = null;
  if (body.vendorId) {
    vendor = await tx.vendor.findFirst({ where: { id: body.vendorId, templeId, isActive: true } });
    if (!vendor) throw new AppError(400, 'VALIDATION_ERROR', 'Choose an active vendor', [{ field: 'vendorId', message: 'Required' }]);
  }
  const { festivalId } = await festivalLink(tx, templeId, { festivalId: body.festivalId, sponsorId: null });
  return {
    festivalId,
    date: toDate(body.date),
    categoryId: category.id,
    vendorId: vendor?.id ?? null,
    payeeName: vendor?.name ?? body.payeeName,
    description: body.description,
    billNumber: body.billNumber ?? null,
    dueDate: toDate(body.dueDate ?? null),
    priority: body.priority,
    requestedBy: body.requestedBy ?? null,
    remarks: body.remarks ?? null,
    amount: new Decimal(body.amount),
  };
}

export async function saveExpense(req, id) {
  const templeId = req.temple.id;
  try {
    return await prisma.$transaction(async (tx) => {
      const data = await details(tx, templeId, req.body);
      let before = null;
      let after;
      if (id) {
        before = await find(req, id, tx);
        const { count } = await tx.expense.updateMany({
          where: { id, templeId, status: { in: ['DRAFT', 'REJECTED'] } },
          data: { ...data, status: 'DRAFT', editedBy: req.user.id },
        });
        if (count !== 1) throw wrongState('Only a draft or rejected expense can be edited');
        after = await tx.expense.findUnique({ where: { id }, include });
      } else {
        const refNo = `${req.temple.code}-E-${String(await nextNumbers(tx, templeId, 'EXPENSE')).padStart(5, '0')}`;
        after = await tx.expense.create({ data: { ...data, templeId, refNo, createdBy: req.user.id }, include });
      }
      await record(tx, req, id ? 'expense.update' : 'expense.create', 'expense', after.id, before, after);
      return view(after);
    });
  } catch (error) {
    throw duplicate(error, 'DUPLICATE_BILL', 'This vendor bill number is already recorded');
  }
}

/** Holds the row until the transaction ends, so what is read next cannot change underneath. */
const lock = (tx, req, id) => tx.$queryRaw`SELECT 1 FROM expenses WHERE id = ${id}::uuid AND temple_id = ${req.temple.id}::uuid FOR UPDATE`;

/** Moves an expense from one of `from` to a new state, only once even under concurrency. */
async function transition(tx, req, id, from, data, action, comment) {
  const { count } = await tx.expense.updateMany({ where: { id, templeId: req.temple.id, status: { in: from } }, data });
  if (count !== 1) throw wrongState('This step is not allowed for the current status');
  await tx.expenseApproval.create({ data: { templeId: req.temple.id, expenseId: id, action, comment, userId: req.user.id } });
  await record(tx, req, `expense.${action.toLowerCase()}`, 'expense', id, null, { status: data.status, comment });
}

const step = (req, id, from, data, action, comment) =>
  prisma.$transaction(async (tx) => {
    await find(req, id, tx);
    await transition(tx, req, id, from, data, action, comment);
    return view(await find(req, id, tx));
  });

export const submitExpense = (req, id) => step(req, id, ['DRAFT'], { status: 'SUBMITTED', submittedBy: req.user.id }, 'SUBMIT', req.body.comment);
export const rejectExpense = (req, id) => step(req, id, ['SUBMITTED'], { status: 'REJECTED' }, 'REJECT', req.body.reason);

/** Approval puts the amount into the books as owed. */
export function approveExpense(req, id) {
  return prisma.$transaction(async (tx) => {
    await lock(tx, req, id);
    const expense = await find(req, id, tx);
    if (expense.status !== 'SUBMITTED') throw wrongState('Only a submitted expense can be approved');
    if ([expense.createdBy, expense.editedBy, expense.submittedBy].includes(req.user.id)) {
      throw new AppError(403, 'SAME_PERSON', 'You cannot approve an expense you entered, edited or submitted');
    }
    const entry = await post(tx, req.temple, {
      date: fromDate(expense.date), type: 'EXPENSE', narration: `${expense.refNo} ${expense.payeeName}`,
      sourceType: 'expense', sourceId: id, createdBy: expense.createdBy, approvedBy: req.user.id, postedBy: req.user.id,
      lines: [
        { accountId: await categoryAccount(tx, req.temple.id, expense.categoryId), debit: expense.amount },
        { accountId: await systemAccount(tx, req.temple.id, 'PAYABLE'), credit: expense.amount },
      ],
    });
    await transition(tx, req, id, ['SUBMITTED'],
      { status: 'APPROVED', approvedBy: req.user.id, approvedAt: new Date(), journalEntryId: entry.id }, 'APPROVE', req.body.comment);
    return view(await find(req, id, tx));
  });
}

/**
 * Withdraws an expense. Before approval anyone who can enter expenses may do it;
 * after approval it needs an approver, no payments, and posts a reversal.
 */
export function cancelExpense(req, id) {
  const { reason } = req.body;
  return prisma.$transaction(async (tx) => {
    await lock(tx, req, id);
    const expense = await find(req, id, tx);
    const approved = ['APPROVED', 'PAID'].includes(expense.status);
    if (!req.temple.permissions.includes(approved ? 'expense:approve' : 'expense:create')) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission for this action');
    }
    if (approved && !expense.paidAmount.isZero()) throw wrongState('Reverse the payments first');
    if (approved) await assertNotSettled(tx, req.temple.id, expense.festivalId);
    await transition(tx, req, id, approved ? ['APPROVED'] : ['DRAFT', 'SUBMITTED', 'REJECTED'], { status: 'CANCELLED' }, 'CANCEL', reason);
    if (approved) await reverse(tx, req.temple, expense.journalEntryId, { narration: `Cancelled ${expense.refNo}: ${reason}`, userId: req.user.id });
    return view(await find(req, id, tx));
  });
}

// ---- payments ----
const paymentView = (p) => ({ ...p, date: fromDate(p.date), idempotencyKey: undefined });

export async function payExpense(req, id) {
  const { date, amount, method, idempotencyKey } = req.body;
  const templeId = req.temple.id;
  const cash = method === 'CASH';
  const reference = cash ? null : req.body.reference;
  const bankAccountId = cash ? null : req.body.bankAccountId;
  if (!cash && !reference) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter the transaction or cheque number', [{ field: 'reference', message: 'Required' }]);
  }

  // A repeated request returns the payment already made instead of paying twice.
  const replay = async () => {
    const found = await prisma.payment.findUnique({ where: { templeId_idempotencyKey: { templeId, idempotencyKey } } });
    if (!found) return null;
    if (found.expenseId !== id || !found.amount.equals(amount) || found.method !== method || fromDate(found.date) !== date) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'This request key was already used for a different payment');
    }
    return { ...paymentView(found), replayed: true };
  };
  const earlier = await replay();
  if (earlier) return earlier;

  try {
    return await prisma.$transaction(async (tx) => {
      await lock(tx, req, id);
      const expense = await find(req, id, tx);
      if (expense.status !== 'APPROVED') throw wrongState('Only an approved, unpaid expense can be paid');
      if (expense.approvedBy === req.user.id) throw new AppError(403, 'SAME_PERSON', 'You cannot pay an expense you approved');
      if (date < fromDate(expense.date)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Payment date is before the bill date', [{ field: 'date', message: 'Too early' }]);
      }
      const value = new Decimal(amount);
      // Conditional update: two payments at once cannot pay more than is owed.
      const { count } = await tx.expense.updateMany({
        where: { id, status: 'APPROVED', paidAmount: { lte: expense.amount.minus(value) } },
        data: { paidAmount: { increment: value } },
      });
      if (count !== 1) throw new AppError(409, 'OVERPAYMENT', 'This is more than the amount still owed');
      await tx.expense.updateMany({ where: { id, paidAmount: { equals: expense.amount } }, data: { status: 'PAID' } });

      const paymentId = randomUUID();
      const year = await openYear(tx, req.temple, date);
      const voucherNo = `${req.temple.code}/${year.label}/PAY/${String(await nextNumbers(tx, templeId, `PAY-${year.label}`)).padStart(6, '0')}`;
      const entry = await post(tx, req.temple, {
        date, type: 'PAYMENT', narration: `Voucher ${voucherNo} for ${expense.refNo}`,
        sourceType: 'payment', sourceId: paymentId, createdBy: req.user.id,
        lines: [
          { accountId: await systemAccount(tx, templeId, 'PAYABLE'), debit: value },
          { accountId: cash ? await systemAccount(tx, templeId, 'CASH') : await bankLedger(tx, templeId, bankAccountId), credit: value },
        ],
      });
      const payment = await tx.payment.create({
        data: {
          id: paymentId, templeId, expenseId: id, voucherNo, date: toDate(date), amount: value, method, reference, bankAccountId,
          paidBy: req.user.id, journalEntryId: entry.id, idempotencyKey,
        },
      });
      await record(tx, req, 'payment.create', 'payment', paymentId, null, { voucherNo, amount, method, refNo: expense.refNo });
      return paymentView(payment);
    });
  } catch (error) {
    if (error.code !== 'P2002') throw error;
    const raced = await replay();
    if (raced) return raced;
    throw new AppError(409, 'DUPLICATE_REFERENCE', 'This payment reference is already recorded for this expense');
  }
}

export async function findPayment(temple, id, db = prisma) {
  const payment = await db.payment.findFirst({ where: { id, templeId: temple.id }, include: { expense: { include } } });
  if (!payment) throw notFoundError('Payment');
  return payment;
}

export function reversePayment(req, id) {
  const { reason } = req.body;
  return prisma.$transaction(async (tx) => {
    const payment = await findPayment(req.temple, id, tx);
    await assertNotSettled(tx, req.temple.id, payment.expense.festivalId);
    const { count } = await tx.payment.updateMany({
      where: { id, status: 'PAID' },
      data: { status: 'REVERSED', reverseReason: reason, reversedBy: req.user.id },
    });
    if (count !== 1) throw wrongState('This payment is already reversed');
    await tx.expense.update({ where: { id: payment.expenseId }, data: { paidAmount: { decrement: payment.amount }, status: 'APPROVED' } });
    await reverse(tx, req.temple, payment.journalEntryId, { narration: `Reversed ${payment.voucherNo}: ${reason}`, userId: req.user.id });
    await record(tx, req, 'payment.reverse', 'payment', id, { status: 'PAID' }, { status: 'REVERSED', reason, voucherNo: payment.voucherNo });
    return paymentView(await tx.payment.findUnique({ where: { id } }));
  });
}

// ---- bills ----
export async function attachBill(req, id) {
  const expense = await find(req, id);
  if (expense.status === 'CANCELLED') throw wrongState('This expense is cancelled');
  const name = await storeFile(req.file, 'attachments', ['.jpg', '.png', '.pdf']);
  try {
    return await prisma.$transaction(async (tx) => {
      const saved = await tx.attachment.create({
        data: {
          templeId: req.temple.id, entity: 'EXPENSE_BILL', recordId: id, fileName: name,
          originalName: req.file.originalname.slice(0, 150), createdBy: req.user.id,
        },
      });
      await record(tx, req, 'attachment.create', 'attachment', saved.id, null, saved);
      return { id: saved.id, originalName: saved.originalName };
    });
  } catch (error) {
    await removeFile('attachments', name);
    throw error;
  }
}

