import { Router } from 'express';
import * as c from '../controllers/temple.controller.js';
import { collectionRoutes } from './collection.routes.js';
import { expenseRoutes } from './expense.routes.js';
import { chitRoutes } from './chit.routes.js';
import { festivalRoutes } from './festival.routes.js';
import { accountingRoutes } from './accounting.routes.js';
import * as m from '../controllers/member.controller.js';
import { loadTemple, requirePermission as can } from '../middleware/temple.js';
import { singleFile } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import * as v from '../validators/temple.validator.js';
import * as mv from '../validators/member.validator.js';

export function organisationRoutes() {
  const router = Router();
  router.get('/', c.listOrganisations);
  router.post('/', validate(v.organisationSchema), c.createOrganisation);
  router.patch('/:id', validate(v.organisationSchema), c.updateOrganisation);
  return router;
}

export function userRoutes() {
  const router = Router();
  router.get('/', c.listUsers);
  router.post('/', validate(v.userCreateSchema), c.createUser);
  router.patch('/:id', validate(v.userUpdateSchema), c.updateUser);
  router.post('/:id/password', validate(v.userPasswordSchema), c.resetUserPassword);
  return router;
}

export function templeRoutes() {
  const router = Router();
  router.get('/', c.listTemples);
  router.post('/', validate(v.templeCreateSchema), c.createTemple);

  // Everything below is scoped to one temple the user can access.
  const temple = Router({ mergeParams: true });
  router.use('/:templeId', loadTemple, temple);

  temple.get('/', c.getTemple);
  temple.patch('/', can('temple:update'), validate(v.templeUpdateSchema), c.updateTemple);

  temple.get('/bank-accounts', can('bank:read'), c.listBankAccounts);
  temple.post('/bank-accounts', can('bank:manage'), validate(v.bankCreateSchema), c.createBankAccount);
  temple.patch('/bank-accounts/:id', can('bank:manage'), validate(v.bankUpdateSchema), c.updateBankAccount);

  temple.get('/committees', can('committee:read'), c.listCommittees);
  temple.post('/committees', can('committee:manage'), validate(v.committeeCreateSchema), c.createCommittee);
  temple.patch('/committees/:id', can('committee:manage'), validate(v.committeeUpdateSchema), c.updateCommittee);
  temple.post('/committees/:id/members', can('committee:manage'), validate(v.seatCreateSchema), c.createSeat);
  temple.patch('/committees/:id/members/:seatId', can('committee:manage'), validate(v.seatUpdateSchema), c.updateSeat);
  temple.delete('/committees/:id/members/:seatId', can('committee:manage'), c.removeSeat);

  temple.get('/users', can('user:read'), c.listTempleUsers);
  temple.post('/users', can('user:manage'), validate(v.grantSchema), c.grantAccess);
  temple.delete('/users/:userId/roles/:role', can('user:manage'), c.revokeAccess);

  temple.get('/members', can('member:read'), m.listMembers);
  temple.post('/members', can('member:manage'), validate(mv.memberCreateSchema), m.createMember);
  temple.get('/members/import-template', can('member:import'), m.importTemplate);
  temple.post('/members/import', can('member:import'), singleFile(2 * 1024 * 1024), m.importMembers);
  temple.get('/members/export', can('member:export'), m.exportMembers);
  temple.get('/members/:id', can('member:read'), m.getMember);
  temple.patch('/members/:id', can('member:manage'), validate(mv.memberUpdateSchema), m.updateMember);
  temple.get('/members/:id/history', can('member:read'), m.memberHistory);
  temple.get('/members/:id/photo', can('member:read'), m.getPhoto);
  temple.put('/members/:id/photo', can('member:manage'), singleFile(1024 * 1024), m.uploadPhoto);

  temple.get('/families', can('member:read'), m.listFamilies);
  temple.post('/families', can('member:manage'), validate(mv.familyCreateSchema), m.createFamily);
  temple.patch('/families/:id', can('member:manage'), validate(mv.familyUpdateSchema), m.updateFamily);
  temple.delete('/families/:id', can('member:manage'), m.removeFamily);

  collectionRoutes(temple);

  expenseRoutes(temple);
  chitRoutes(temple);
  festivalRoutes(temple);
  accountingRoutes(temple);

  return router;
}
