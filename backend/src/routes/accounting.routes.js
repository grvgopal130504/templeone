import { z } from 'zod';
import { requirePermission as can } from '../middleware/temple.js';
import { validate } from '../middleware/validate.js';
import * as a from '../services/accounting.service.js';
import { audit } from '../services/audit.service.js';
import { toCsv, toPdf, toXlsx } from '../services/export.service.js';
import { DRILL_KINDS, drillDown } from '../services/dashboard.drill.js';
import { templeDashboard } from '../services/finance.service.js';
import { REPORTS } from '../services/report.service.js';
import { idParam, notFoundError, parseQuery } from '../utils/data.js';
import { AppError, ok } from '../utils/http.js';
import * as v from '../validators/accounting.validator.js';
import { isoDate } from '../validators/temple.validator.js';

const rid = (req) => idParam(req.params.id);
export const reportQuery = z.object({
  from: isoDate.optional(), to: isoDate.optional(), accountId: z.uuid().optional(), bankAccountId: z.uuid().optional(),
  memberId: z.uuid().optional(), festivalId: z.uuid().optional(), format: z.enum(['json', 'csv', 'xlsx', 'pdf']).default('json'),
});

const drillQuery = z.object({
  kind: z.enum(DRILL_KINDS),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  key: z.string().max(40).optional(),
});

export function reportFor(req) {
  const report = Object.hasOwn(REPORTS, req.params.key) ? REPORTS[req.params.key] : null;
  if (!report) throw notFoundError('Report');
  if (!req.temple.permissions.includes(report.permission)) throw new AppError(403, 'FORBIDDEN', 'You do not have permission for this action');
  return report;
}

export function accountingRoutes(t) {
  const act = (method, path, permission, schema, work) =>
    t[method](path, can(permission), ...(schema ? [validate(schema)] : []), async (req, res) =>
      ok(res, (await work(req)) ?? null, {}, method === 'post' ? 201 : 200));

  act('post', '/accounts', 'account:manage', v.accountSchema, a.createAccount);
  t.patch('/accounts/:id', can('account:manage'), validate(v.accountUpdateSchema), async (req, res) => ok(res, await a.updateAccount(req, rid(req))));
  t.get('/vouchers', can('account:read'), async (req, res) => {
    const { data, meta } = await a.listVouchers(req.temple.id, parseQuery(v.voucherQuery, req.query));
    ok(res, data, meta);
  });
  act('post', '/vouchers', 'voucher:create', v.voucherSchema, a.createVoucher);
  act('post', '/vouchers/:id/approve', 'voucher:approve', null, (req) => a.approveVoucher(req, rid(req)));
  act('post', '/vouchers/:id/cancel', 'voucher:create', v.reasonSchema, (req) => a.cancelVoucher(req, rid(req)));
  act('post', '/vouchers/:id/reverse', 'voucher:approve', v.reasonSchema, (req) => a.reverseVoucher(req, rid(req)));

  act('get', '/reconciliation', 'account:read', null, (req) => a.reconciliation(req.temple.id, parseQuery(v.reconcileQuery, req.query)));
  act('put', '/reconciliation/lines/:id', 'bank:reconcile', v.clearSchema, (req) => a.clearLine(req, rid(req)));
  act('post', '/reconciliation', 'bank:reconcile', v.reconcileSchema, a.saveReconciliation);
  act('get', '/cash-counts', 'account:read', null, (req) => a.listCashCounts(req.temple.id));
  act('post', '/cash-counts', 'bank:reconcile', v.cashCountSchema, a.saveCashCount);

  act('get', '/financial-years', 'account:read', null, (req) => a.listYears(req.temple.id));
  act('post', '/financial-years/:id/close', 'year:close', null, (req) => a.closeYear(req, rid(req)));

  // Which reports this person may open; each checks its own permission.
  t.get('/reports', (req, res) =>
    ok(res, Object.entries(REPORTS)
      .filter(([, r]) => req.temple.permissions.includes(r.permission))
      .map(([key, r]) => ({ key, title: r.title[0], titleTa: r.title[1], params: r.params }))));
  t.get('/reports/:key', async (req, res) => {
    const report = reportFor(req);
    const { format, ...query } = parseQuery(reportQuery, req.query);
    const result = await report.run(req.temple, query);
    if (format === 'json') return ok(res, result);
    await audit({ actorId: req.user.id, templeId: req.temple.id, action: 'report.export', entity: 'report', after: { report: req.params.key, format }, ipAddress: req.ip });
    const title = report.title[0];
    const file = format === 'csv' ? toCsv(result) : format === 'xlsx' ? await toXlsx(result, title) : Buffer.from(await toPdf(result, req.temple, title, query));
    res.attachment(`${req.params.key}.${format}`);
    return res.send(file);
  });
  act('get', '/dashboard', 'account:read', null, (req) => templeDashboard(req.temple));
  act('get', '/dashboard/drill', 'account:read', null, (req) => drillDown(req.temple, parseQuery(drillQuery, req.query)));
}
