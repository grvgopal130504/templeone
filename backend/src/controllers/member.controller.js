import { sendStored } from '../utils/files.js';
import * as members from '../services/member.service.js';
import * as families from '../services/family.service.js';
import * as sheets from '../services/import.service.js';
import { idParam, parseQuery } from '../utils/data.js';
import { ok } from '../utils/http.js';
import { listSchema } from '../validators/member.validator.js';

const rid = (req) => idParam(req.params.id);

export async function listMembers(req, res) {
  const { data, meta } = await members.listMembers(req.temple, parseQuery(listSchema, req.query));
  ok(res, data, meta);
}
export const getMember = async (req, res) => ok(res, members.memberView(await members.findMember(req.temple, rid(req))));
export const createMember = async (req, res) => ok(res, await members.createMember(req), {}, 201);
export const updateMember = async (req, res) => ok(res, await members.updateMember(req, rid(req)));
export const memberHistory = async (req, res) => ok(res, await members.memberHistory(req.temple, rid(req)));

export async function uploadPhoto(req, res) {
  await members.savePhoto(req, rid(req));
  ok(res);
}
export async function getPhoto(req, res) {
  const { file, type } = await members.photoPath(req.temple, rid(req));
  res.type(type).set('Content-Disposition', 'inline');
  sendStored(res, file);
}

const sendSheet = (res, name, buffer) =>
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment(name).send(buffer);

export const importTemplate = async (_req, res) => sendSheet(res, 'members-template.xlsx', await sheets.template());
export const exportMembers = async (req, res) =>
  sendSheet(res, `${req.temple.code}-members.xlsx`, await sheets.exportMembers(req, parseQuery(listSchema, req.query)));
export const importMembers = async (req, res) => ok(res, await sheets.importMembers(req), {}, 201);

export async function listFamilies(req, res) {
  const { data, meta } = await families.listFamilies(req.temple, parseQuery(listSchema, req.query));
  ok(res, data, meta);
}
export const createFamily = async (req, res) => ok(res, await families.saveFamily(req), {}, 201);
export const updateFamily = async (req, res) => ok(res, await families.saveFamily(req, rid(req)));
export async function removeFamily(req, res) {
  await families.removeFamily(req, rid(req));
  ok(res);
}
