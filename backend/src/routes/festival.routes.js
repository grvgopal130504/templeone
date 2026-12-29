import { requirePermission as can } from '../middleware/temple.js';
import { validate } from '../middleware/validate.js';
import * as f from '../services/festival.service.js';
import { idParam, parseQuery } from '../utils/data.js';
import { ok } from '../utils/http.js';
import * as v from '../validators/festival.validator.js';

const rid = (req) => idParam(req.params.id);

export function festivalRoutes(t) {
  const act = (method, path, permission, schema, work) =>
    t[method](path, can(permission), ...(schema ? [validate(schema)] : []), async (req, res) =>
      ok(res, (await work(req)) ?? null, {}, method === 'post' ? 201 : 200));

  act('get', '/festivals', 'festival:read', null, (req) => f.listFestivals(req.temple.id));
  act('post', '/festivals', 'festival:manage', v.festivalSchema, (req) => f.saveFestival(req));
  act('get', '/festivals/:id', 'festival:read', null, (req) => f.getFestival(req, rid(req)));
  act('patch', '/festivals/:id', 'festival:manage', v.festivalSchema, (req) => f.saveFestival(req, rid(req)));
  act('put', '/festivals/:id/budget', 'festival:manage', v.budgetSchema, (req) => f.saveBudget(req, rid(req)));
  act('post', '/festivals/:id/sponsors', 'festival:manage', v.sponsorSchema, (req) => f.addPerson(req, rid(req), 'sponsor'));
  act('delete', '/sponsors/:id', 'festival:manage', null, (req) => f.removePerson(req, rid(req), 'sponsor'));
  act('post', '/festivals/:id/volunteers', 'festival:manage', v.volunteerSchema, (req) => f.addPerson(req, rid(req), 'volunteer'));
  act('delete', '/volunteers/:id', 'festival:manage', null, (req) => f.removePerson(req, rid(req), 'volunteer'));
  act('post', '/festivals/:id/settle', 'festival:settle', null, (req) => f.settle(req, rid(req)));
  act('post', '/festivals/:id/reopen', 'festival:settle', v.reasonSchema, (req) => f.setStatus(req, rid(req), 'SETTLED', 'PLANNED', 'reopen'));
  act('post', '/festivals/:id/cancel', 'festival:manage', v.reasonSchema, (req) => f.setStatus(req, rid(req), 'PLANNED', 'CANCELLED', 'cancel'));
  act('get', '/calendar', 'festival:read', null, (req) => f.calendar(req.temple.id, parseQuery(v.monthQuery, req.query).month));
  act('post', '/events', 'festival:manage', v.eventSchema, (req) => f.saveEvent(req));
  act('patch', '/events/:id', 'festival:manage', v.eventSchema, (req) => f.saveEvent(req, rid(req)));
  act('delete', '/events/:id', 'festival:manage', null, (req) => f.removeEvent(req, rid(req)));
}
