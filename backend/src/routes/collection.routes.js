import { prisma } from '../config/db.js';
import { ensureLedgers } from '../services/posting.service.js';
import { openFestivals } from '../services/festival.link.js';
import { requirePermission as can } from '../middleware/temple.js';
import { singleFile } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import * as donations from '../services/donation.service.js';
import * as hundi from '../services/hundi.service.js';
import * as ledger from '../services/ledger.service.js';
import { countingStatement, receiptPdf } from '../services/pdf.service.js';
import * as receipts from '../services/receipt.service.js';
import * as sandha from '../services/sandha.service.js';
import { maskAccount, record } from '../services/temple.service.js';
import { idParam, notFoundError, parseQuery } from '../utils/data.js';
import { filePath, fileType, removeFile, sendStored, storeFile } from '../utils/files.js';
import { AppError, ok } from '../utils/http.js';
import * as v from '../validators/collection.validator.js';

const rid = (req, name = 'id') => idParam(req.params[name]);
const created = (res, data) => ok(res, data, {}, data?.replayed ? 200 : 201);
const paged = (res, { data, meta }) => ok(res, data, meta);
const sendPdf = (res, name, buffer) => res.type('application/pdf').set('Content-Disposition', `inline; filename="${name}"`).send(buffer);

/** Phase 3 routes, mounted on the per-temple router. */
export function collectionRoutes(t) {
  // What a collector needs to fill in a payment, without opening bank details to them.
  t.get('/collection-options', can('collection:create'), async (req, res) => {
    const templeId = req.temple.id;
    const [funds, banks] = await Promise.all([
      donations.listFunds(templeId),
      prisma.templeBankAccount.findMany({ where: { templeId, isActive: true, isChit: false }, select: { id: true, bankName: true, accountNumber: true } }),
    ]);
    const festivals = await openFestivals(templeId);
    ok(res, {
      festivals,
      funds: funds.filter((f) => f.isActive).map(({ id, name, nameTa }) => ({ id, name, nameTa })),
      banks: banks.map((b) => ({ id: b.id, label: `${b.bankName} ${maskAccount(b.accountNumber)}` })),
    });
  });

  t.post('/sandha', can('collection:create'), validate(v.sandhaSchema), async (req, res) => created(res, await sandha.collectSandha(req)));
  t.post('/donations', can('collection:create'), validate(v.donationSchema), async (req, res) => created(res, await donations.collectDonation(req)));

  t.get('/receipts', can('collection:read'), async (req, res) => paged(res, await receipts.listReceipts(req, parseQuery(v.receiptQuery, req.query))));
  t.get('/receipts/:id', can('collection:read'), async (req, res) => ok(res, receipts.receiptView(await receipts.findReceipt(req, rid(req)))));
  t.get('/receipts/:id/pdf', can('collection:read'), async (req, res) => {
    const receipt = await receipts.findReceipt(req, rid(req));
    sendPdf(res, `${receipt.receiptNo.replaceAll('/', '-')}.pdf`, await receiptPdf(req.temple, receipt));
  });
  t.post('/receipts/:id/cancel', can('collection:cancel'), validate(v.cancelSchema), async (req, res) => ok(res, await receipts.cancelReceipt(req, rid(req))));
  t.get('/members/:id/payments', can('collection:read'), async (req, res) => ok(res, await receipts.memberPayments(req, rid(req))));
  t.get('/collectors', can('collection:read'), async (req, res) => ok(res, await sandha.collectorSummary(req, parseQuery(v.rangeQuery, req.query))));

  t.get('/subscriptions', can('collection:read'), async (req, res) => ok(res, await sandha.listSubscriptions(req, parseQuery(v.dueQuery, req.query))));
  t.post('/subscriptions', can('subscription:manage'), validate(v.subscriptionCreateSchema), async (req, res) => created(res, await sandha.createSubscription(req)));
  t.get('/subscription-collectors', can('subscription:manage'), async (req, res) => ok(res, await sandha.listPlanCollectors(req.temple.id)));
  t.patch('/subscriptions/:id', can('subscription:manage'), validate(v.subscriptionUpdateSchema), async (req, res) => ok(res, await sandha.updateSubscription(req, rid(req))));

  t.get('/funds', can('collection:read_all'), async (req, res) => ok(res, await donations.listFunds(req.temple.id)));
  t.post('/funds', can('fund:manage'), validate(v.fundCreateSchema), async (req, res) => created(res, await donations.saveFund(req)));
  t.patch('/funds/:id', can('fund:manage'), validate(v.fundUpdateSchema), async (req, res) => ok(res, await donations.saveFund(req, rid(req))));

  t.get('/accounts', can('account:read'), async (req, res) => {
    await ensureLedgers(prisma, req.temple.id);
    ok(res, await ledger.accountBalances(req.temple.id));
  });
  t.get('/donors', can('collection:read_all'), async (req, res) => ok(res, await donations.listDonors(req.temple.id)));
  t.get('/journal', can('account:read'), async (req, res) => paged(res, await ledger.journal(req.temple.id, parseQuery(v.pageQuery, req.query))));

  t.put('/logo', can('temple:update'), singleFile(512 * 1024), async (req, res) => {
    const name = await storeFile(req.file, 'logos', ['.jpg', '.png']);
    const previous = req.temple.logoFile;
    await prisma.$transaction(async (tx) => {
      await tx.temple.update({ where: { id: req.temple.id }, data: { logoFile: name } });
      await record(tx, req, 'temple.logo', 'temple', req.temple.id, null, null);
    });
    if (previous) await removeFile('logos', previous);
    ok(res);
  });
  t.get('/logo', (req, res) => {
    if (!req.temple.logoFile) throw notFoundError('Logo');
    res.type(fileType(req.temple.logoFile));
    sendStored(res, filePath('logos', req.temple.logoFile));
  });

  // ---- hundi ----
  t.get('/hundi/boxes', can('hundi:read'), async (req, res) => ok(res, await hundi.listBoxes(req.temple.id)));
  t.post('/hundi/boxes', can('hundi:manage'), validate(v.boxCreateSchema), async (req, res) => created(res, await hundi.createBox(req)));
  t.patch('/hundi/boxes/:id', can('hundi:manage'), validate(v.boxUpdateSchema), async (req, res) => ok(res, await hundi.updateBox(req, rid(req))));

  t.get('/hundi/report', can('hundi:read'), async (req, res) => ok(res, await hundi.report(req.temple, parseQuery(v.reportQuery, req.query))));
  t.get('/hundi/digital', can('hundi:read'), async (req, res) => ok(res, await hundi.listDigital(req.temple.id)));
  t.post('/hundi/digital', can('hundi:post'), validate(v.digitalSchema), async (req, res) => created(res, await hundi.addDigital(req)));
  t.post('/hundi/digital/:id/reverse', can('hundi:post'), validate(v.reasonSchema), async (req, res) => ok(res, await hundi.reverseDigital(req, rid(req))));

  t.get('/hundi/collections', can('hundi:read'), async (req, res) => paged(res, await hundi.listCollections(req.temple.id, parseQuery(v.collectionQuery, req.query))));
  t.post('/hundi/collections', can('hundi:count'), validate(v.openSchema), async (req, res) => created(res, await hundi.openBox(req)));
  t.get('/hundi/collections/:id', can('hundi:read'), async (req, res) => ok(res, await hundi.getCollection(req.temple, rid(req))));
  t.get('/hundi/collections/:id/statement', can('hundi:read'), async (req, res) => {
    const c = await hundi.getCollection(req.temple, rid(req));
    sendPdf(res, `${c.refNo}.pdf`, await countingStatement(req.temple, c));
  });
  t.put('/hundi/collections/:id/count', can('hundi:count'), validate(v.countSchema), async (req, res) => ok(res, await hundi.saveCount(req, rid(req))));

  const step = (path, permission, action, schema) =>
    t.post(`/hundi/collections/:id/${path}`, can(permission), ...(schema ? [validate(schema)] : []), async (req, res) => ok(res, await action(req, rid(req))));
  step('verify', 'hundi:verify', hundi.verifyCount);
  step('reject', 'hundi:verify', hundi.rejectCount, v.reasonSchema);
  step('cancel', 'hundi:verify', hundi.cancelSession, v.reasonSchema);
  step('post', 'hundi:post', hundi.postCollection);
  step('deposit', 'hundi:deposit', hundi.deposit, v.depositSchema);
  step('approve-difference', 'hundi:approve', hundi.approveDifference);
  step('reject-difference', 'hundi:approve', hundi.rejectDifference, v.reasonSchema);
  step('reverse', 'hundi:approve', hundi.reverseCollection, v.reasonSchema);

  t.post('/hundi/collections/:id/valuables', can('hundi:count'), validate(v.valuableSchema), async (req, res) => created(res, await hundi.addValuable(req, rid(req))));
  t.delete('/hundi/collections/:id/valuables/:valuableId', can('hundi:count'), async (req, res) =>
    ok(res, await hundi.removeValuable(req, rid(req), rid(req, 'valuableId'))));
  // Counters attach opening and valuable photos; depositors attach the slip.
  const mayAttach = (req, res, next) => {
    const { entity } = parseQuery(v.attachQuery, req.query);
    return can(entity === 'DEPOSIT_SLIP' ? 'hundi:deposit' : 'hundi:count')(req, res, next);
  };
  t.post('/hundi/collections/:id/attachments', mayAttach, singleFile(2 * 1024 * 1024), async (req, res) =>
    created(res, await hundi.attach(req, rid(req), parseQuery(v.attachQuery, req.query))));
  t.get('/attachments/:id', async (req, res) => {
    const file = await hundi.findAttachment(req.temple, rid(req));
    const needed = file.entity === 'EXPENSE_BILL' ? 'expense:read' : 'hundi:read';
    if (!req.temple.permissions.includes(needed)) throw new AppError(403, 'FORBIDDEN', 'You do not have permission for this action');
    res.type(fileType(file.fileName)).set('Content-Disposition', 'inline');
    sendStored(res, filePath('attachments', file.fileName));
  });
}
