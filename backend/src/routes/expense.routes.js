import { prisma } from '../config/db.js';
import { openFestivals } from '../services/festival.link.js';
import { requirePermission as can } from '../middleware/temple.js';
import { singleFile } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import * as budgets from '../services/budget.service.js';
import * as expenses from '../services/expense.service.js';
import { paymentVoucher } from '../services/pdf.service.js';
import { maskAccount } from '../services/temple.service.js';
import { idParam, parseQuery } from '../utils/data.js';
import { AppError, ok } from '../utils/http.js';
import * as v from '../validators/expense.validator.js';

const rid = (req) => idParam(req.params.id);
const created = (res, data) => ok(res, data, {}, data?.replayed ? 200 : 201);
const canAny = (...permissions) => (req, res, next) =>
  permissions.some((p) => req.temple.permissions.includes(p))
    ? next()
    : next(new AppError(403, 'FORBIDDEN', 'You do not have permission for this action'));

/** Phase 4 routes, mounted on the per-temple router. */
export function expenseRoutes(t) {
  // What is needed to enter or pay an expense, with bank numbers masked.
  t.get('/expense-options', canAny('expense:create', 'expense:pay'), async (req, res) => {
    const templeId = req.temple.id;
    const [categories, vendors, banks] = await Promise.all([
      expenses.listCategories(templeId),
      prisma.vendor.findMany({ where: { templeId, isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      prisma.templeBankAccount.findMany({ where: { templeId, isActive: true, isChit: false }, select: { id: true, bankName: true, accountNumber: true } }),
    ]);
    const festivals = await openFestivals(templeId);
    ok(res, {
      festivals,
      categories: categories.filter((c) => c.isActive).map(({ id, name, nameTa }) => ({ id, name, nameTa })),
      vendors,
      banks: banks.map((b) => ({ id: b.id, label: `${b.bankName} ${maskAccount(b.accountNumber)}` })),
    });
  });

  t.get('/vendors', can('expense:read'), async (req, res) => ok(res, await expenses.listVendors(req.temple.id, req.temple.permissions.includes('expense:configure'))));
  t.post('/vendors', can('expense:configure'), validate(v.vendorCreateSchema), async (req, res) => created(res, await expenses.saveLookup(req, 'vendor')));
  t.patch('/vendors/:id', can('expense:configure'), validate(v.vendorUpdateSchema), async (req, res) => ok(res, await expenses.saveLookup(req, 'vendor', rid(req))));
  t.get('/expense-categories', can('expense:read'), async (req, res) => ok(res, await expenses.listCategories(req.temple.id)));
  t.post('/expense-categories', can('expense:configure'), validate(v.categoryCreateSchema), async (req, res) => created(res, await expenses.saveLookup(req, 'expenseCategory')));
  t.patch('/expense-categories/:id', can('expense:configure'), validate(v.categoryUpdateSchema), async (req, res) => ok(res, await expenses.saveLookup(req, 'expenseCategory', rid(req))));

  t.get('/expenses', can('expense:read'), async (req, res) => {
    const { data, meta } = await expenses.listExpenses(req, parseQuery(v.expenseQuery, req.query));
    ok(res, data, meta);
  });
  t.post('/expenses', can('expense:create'), validate(v.expenseSchema), async (req, res) => created(res, await expenses.saveExpense(req)));
  t.get('/expenses/:id', can('expense:read'), async (req, res) => ok(res, await expenses.getExpense(req, rid(req))));
  t.patch('/expenses/:id', can('expense:create'), validate(v.expenseSchema), async (req, res) => ok(res, await expenses.saveExpense(req, rid(req))));

  t.post('/expenses/:id/submit', can('expense:create'), validate(v.commentSchema), async (req, res) => ok(res, await expenses.submitExpense(req, rid(req))));
  t.post('/expenses/:id/approve', can('expense:approve'), validate(v.commentSchema), async (req, res) => ok(res, await expenses.approveExpense(req, rid(req))));
  t.post('/expenses/:id/reject', can('expense:approve'), validate(v.reasonSchema), async (req, res) => ok(res, await expenses.rejectExpense(req, rid(req))));
  // Which permission applies depends on whether it has been approved.
  t.post('/expenses/:id/cancel', canAny('expense:create', 'expense:approve'), validate(v.reasonSchema), async (req, res) => ok(res, await expenses.cancelExpense(req, rid(req))));

  t.post('/expenses/:id/payments', can('expense:pay'), validate(v.paymentSchema), async (req, res) => created(res, await expenses.payExpense(req, rid(req))));
  t.post('/payments/:id/reverse', can('expense:approve'), validate(v.reasonSchema), async (req, res) => ok(res, await expenses.reversePayment(req, rid(req))));
  t.get('/payments/:id/voucher', can('expense:read'), async (req, res) => {
    const payment = await expenses.findPayment(req.temple, rid(req));
    const pdf = await paymentVoucher(req.temple, payment);
    res.type('application/pdf').set('Content-Disposition', `inline; filename="${payment.voucherNo.replaceAll('/', '-')}.pdf"`).send(pdf);
  });
  t.post('/expenses/:id/attachments', canAny('expense:create', 'expense:pay'), singleFile(2 * 1024 * 1024), async (req, res) =>
    created(res, await expenses.attachBill(req, rid(req))));

  t.get('/budgets', can('budget:read'), async (req, res) => ok(res, await budgets.getBudget(req.temple, parseQuery(v.budgetQuery, req.query).date)));
  t.put('/budgets', can('budget:manage'), validate(v.budgetSchema), async (req, res) => ok(res, await budgets.saveBudget(req)));
  t.post('/budgets/:id/approve', can('budget:approve'), validate(v.budgetApprovalSchema), async (req, res) => ok(res, await budgets.approveBudget(req, rid(req))));
}
