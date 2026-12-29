import * as temples from '../services/temple.service.js';
import * as users from '../services/user.service.js';
import { idParam } from '../utils/data.js';
import { ok } from '../utils/http.js';

const rid = (req, name = 'id') => idParam(req.params[name]);

export const listOrganisations = async (req, res) => ok(res, await temples.listOrganisations(req.user));
export const createOrganisation = async (req, res) => ok(res, await temples.saveOrganisation(req), {}, 201);
export const updateOrganisation = async (req, res) => ok(res, await temples.saveOrganisation(req, rid(req)));

export const listTemples = async (req, res) => ok(res, await temples.listTemples(req.user));
export const createTemple = async (req, res) => ok(res, await temples.createTemple(req), {}, 201);
export const getTemple = (req, res) => ok(res, req.temple);
export const updateTemple = async (req, res) => ok(res, await temples.updateTemple(req));

export const listBankAccounts = async (req, res) => ok(res, await temples.listBankAccounts(req.temple));
export const createBankAccount = async (req, res) => ok(res, await temples.saveBankAccount(req), {}, 201);
export const updateBankAccount = async (req, res) => ok(res, await temples.saveBankAccount(req, rid(req)));

export const listCommittees = async (req, res) => ok(res, await temples.listCommittees(req.temple));
export const createCommittee = async (req, res) => ok(res, await temples.saveCommittee(req), {}, 201);
export const updateCommittee = async (req, res) => ok(res, await temples.saveCommittee(req, rid(req)));
export const createSeat = async (req, res) => ok(res, await temples.saveSeat(req, rid(req)), {}, 201);
export const updateSeat = async (req, res) => ok(res, await temples.saveSeat(req, rid(req), rid(req, 'seatId')));
export async function removeSeat(req, res) {
  await temples.removeSeat(req, rid(req), rid(req, 'seatId'));
  ok(res);
}

export const listUsers = async (req, res) => ok(res, await users.listUsers(req.user));
export const createUser = async (req, res) => ok(res, await users.createUser(req), {}, 201);
export const resetUserPassword = async (req, res) => ok(res, (await users.resetUserPassword(req, rid(req))) ?? null);
export const updateUser = async (req, res) => ok(res, await users.updateUser(req, rid(req)));
export const listTempleUsers = async (req, res) => ok(res, await users.listTempleUsers(req.temple));
export const grantAccess = async (req, res) => ok(res, await users.grantAccess(req), {}, 201);
export async function revokeAccess(req, res) {
  await users.revokeAccess(req, rid(req, 'userId'), req.params.role);
  ok(res);
}
