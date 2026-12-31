import { prisma } from '../config/db.js';
import { requirePermission as can } from '../middleware/temple.js';
import { validate } from '../middleware/validate.js';
import * as chit from '../services/chit.service.js';
import * as ledger from '../services/ledger.service.js';
import { slip } from '../services/pdf.service.js';
import { maskAccount } from '../services/temple.service.js';
import { fromDate, idParam, parseQuery } from '../utils/data.js';
import { ok } from '../utils/http.js';
import { formatINR, rupeesInWords } from '../utils/words.js';
import { pageQuery } from '../validators/collection.validator.js';
import * as v from '../validators/chit.validator.js';

const rid = (req) => idParam(req.params.id);

/** Phase 5 routes. Chit money has its own accounts and journal. */
export function chitRoutes(t) {
  const act = (method, path, permission, schema, work) =>
    t[method](path, can(permission), ...(schema ? [validate(schema)] : []), async (req, res) => {
      const data = await work(req);
      ok(res, data ?? null, {}, method === 'post' && !data?.replayed ? 201 : 200);
    });

  act('get', '/chit/schemes', 'chit:read', null, (req) => chit.listSchemes(req.temple.id));
  act('post', '/chit/schemes', 'chit:manage', v.schemeSchema, chit.createScheme);
  act('patch', '/chit/schemes/:id', 'chit:manage', v.activeSchema, (req) => chit.setSchemeActive(req, rid(req)));
  act('get', '/chit/groups', 'chit:read', null, (req) => chit.listGroups(req.temple.id));
  act('post', '/chit/groups', 'chit:manage', v.groupSchema, chit.createGroup);
  act('get', '/chit/groups/:id', 'chit:read', null, (req) => chit.getGroup(req.temple, rid(req)));
  act('patch', '/chit/groups/:id', 'chit:manage', v.groupUpdateSchema, (req) => chit.updateGroup(req, rid(req)));
  act('patch', '/chit/tickets/:id', 'chit:manage', v.nomineeSchema, (req) => chit.setNominee(req, rid(req)));
  act('post', '/chit/groups/:id/tickets', 'chit:manage', v.ticketSchema, (req) => chit.addTicket(req, rid(req)));
  act('delete', '/chit/tickets/:id', 'chit:manage', null, (req) => chit.removeTicket(req, rid(req)));
  act('post', '/chit/groups/:id/activate', 'chit:manage', null, (req) => chit.setGroupStatus(req, rid(req), 'ACTIVE'));
  act('post', '/chit/groups/:id/cancel', 'chit:manage', null, (req) => chit.setGroupStatus(req, rid(req), 'CANCELLED'));
  act('post', '/chit/groups/:id/auctions', 'chit:auction', v.auctionSchema, (req) => chit.openAuction(req, rid(req)));
  act('post', '/chit/auctions/:id/bids', 'chit:auction', v.bidSchema, (req) => chit.placeBid(req, rid(req)));
  act('post', '/chit/auctions/:id/close', 'chit:auction', v.closeSchema, (req) => chit.closeAuction(req, rid(req)));
  act('post', '/chit/auctions/:id/reverse', 'chit:reverse', v.reasonSchema, (req) => chit.reverseAuction(req, rid(req)));
  act('post', '/chit/tickets/:id/payments', 'chit:collect', v.collectSchema, (req) => chit.collect(req, rid(req)));
  act('post', '/chit/payments/:id/reverse', 'chit:reverse', v.reasonSchema, (req) => chit.reversePayment(req, rid(req)));
  act('post', '/chit/auctions/:id/payout', 'chit:payout', v.prizeSchema, (req) => chit.payPrize(req, rid(req)));
  act('post', '/chit/groups/:id/settle', 'chit:payout', v.settleSchema, (req) => chit.settle(req, rid(req)));
  act('post', '/chit/payouts/:id/reverse', 'chit:reverse', v.reasonSchema, (req) => chit.reversePayout(req, rid(req)));

  t.get('/chit/banks', can('chit:read'), async (req, res) => {
    const banks = await prisma.templeBankAccount.findMany({ where: { templeId: req.temple.id, isActive: true, isChit: true } });
    ok(res, banks.map((b) => ({ id: b.id, label: `${b.bankName} ${maskAccount(b.accountNumber)}` })));
  });
  act('get', '/chit/accounts', 'chit:read', null, (req) => ledger.accountBalances(req.temple.id, 'CHIT'));
  t.get('/chit/journal', can('chit:read'), async (req, res) => {
    const { data, meta } = await ledger.journal(req.temple.id, parseQuery(pageQuery, req.query), 'CHIT');
    ok(res, data, meta);
  });

  t.get('/chit/payments/:id/receipt', can('chit:read'), async (req, res) => {
    const p = await chit.findPayment(req.temple, rid(req));
    const { member, group, ticketNo } = p.ticket;
    const pdf = await slip(req.temple, 'Chit receipt / சீட்டு ரசீது', [
      ['Receipt no. / ரசீது எண்', p.receiptNo],
      ['Date / தேதி', fromDate(p.date).split('-').reverse().join('-')],
      ['Received from / பெயர்', `${member.name} (${member.memberCode})`],
      ['Group / குழு', `${group.code} - ${group.name}`],
      ['Ticket / சீட்டு எண்', String(ticketNo)],
      ['Amount / தொகை', formatINR(p.amount)],
      ['In words / எழுத்தில்', rupeesInWords(p.amount)],
      ['Paid by / செலுத்திய முறை', p.method],
      ['Reference / குறிப்பு எண்', p.reference],
    ], ['Member / உறுப்பினர்', 'Authorised signature / கையொப்பம்'], p.status === 'REVERSED');
    res.type('application/pdf').set('Content-Disposition', `inline; filename="${p.receiptNo.replaceAll('/', '-')}.pdf"`).send(pdf);
  });
}
