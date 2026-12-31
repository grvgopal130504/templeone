import ExcelJS from 'exceljs';
import { prisma } from '../config/db.js';
import { AppError } from '../utils/http.js';
import { fromDate, toDate } from '../utils/data.js';
import { memberImportSchema } from '../validators/member.validator.js';
import { code, nextNumbers, searchWhere } from './member.service.js';
import { record } from './temple.service.js';

export const MAX_ROWS = 2000;
const COLUMNS = [
  ['name', 'Name'], ['nameTa', 'Name (Tamil)'], ['gender', 'Gender'], ['dateOfBirth', 'Date of birth'],
  ['phone', 'Phone'], ['email', 'Email'], ['address', 'Address'], ['city', 'City'], ['district', 'District'],
  ['state', 'State'], ['pincode', 'PIN code'], ['status', 'Status'], ['joinedOn', 'Joined on'], ['notes', 'Notes'],
  ['guardianName', 'Father or spouse name'], ['maritalStatus', 'Marital status'], ['weddingDate', 'Wedding date'], ['occupation', 'Occupation'],
  ['alternatePhone', 'Alternate phone'], ['nakshatram', 'Nakshatram'], ['rasi', 'Rasi'], ['gothram', 'Gothram'], ['bloodGroup', 'Blood group'],
];
const DATES = ['dateOfBirth', 'joinedOn', 'weddingDate'];
// Written in capitals in the database.
const CODES = ['gender', 'status', 'maritalStatus', 'nakshatram', 'rasi', 'bloodGroup'];

const dmy = (iso) => (iso ? iso.split('-').reverse().join('-') : '');

async function workbook(rows, extra = []) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Members');
  sheet.columns = [...extra, ...COLUMNS].map(([key, header]) => ({ key, header, width: 18, style: { numFmt: '@' } }));
  sheet.getRow(1).font = { bold: true };
  // Values are written as text, so nothing is evaluated as a formula.
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await book.xlsx.writeBuffer());
}

export const template = () => workbook([]);

export async function exportMembers(req, query) {
  const rows = await prisma.member.findMany({ where: searchWhere(req.temple.id, query), orderBy: { memberCode: 'asc' } });
  const file = await workbook(
    rows.map((m) => ({ ...m, dateOfBirth: dmy(fromDate(m.dateOfBirth)), joinedOn: dmy(fromDate(m.joinedOn)), weddingDate: dmy(fromDate(m.weddingDate)) })),
    [['memberCode', 'Member ID']],
  );
  await record(prisma, req, 'member.export', 'member', null, null, { count: rows.length });
  return file;
}

function cellText(value, isDate) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if (value.richText) return value.richText.map((r) => r.text).join('').trim();
    if (value.text) return String(value.text).trim();
    throw new Error('Formulas are not accepted');
  }
  const text = String(value).trim();
  const match = isDate && /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
}

const fail = (message, details) => new AppError(400, 'IMPORT_INVALID', message, details);
const key = (m) => `${m.name.toLowerCase()}|${(m.phone ?? '').replace(/\D/g, '')}`;

/** All rows are validated first. One bad row means nothing is imported. */
export async function importMembers(req) {
  if (!req.file) throw new AppError(400, 'BAD_UPLOAD', 'Choose a file');
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(req.file.buffer);
  } catch {
    throw new AppError(400, 'BAD_UPLOAD', 'This is not a readable .xlsx file');
  }
  const sheet = book.worksheets[0];
  if (!sheet) throw fail('The file has no sheet');

  const columns = [];
  sheet.getRow(1).eachCell((cell, i) => {
    const header = String(cell.value ?? '').trim().toLowerCase();
    const column = COLUMNS.find(([, label]) => label.toLowerCase() === header);
    if (column) columns.push([i, column[0], column[1]]);
  });
  if (!columns.some(([, field]) => field === 'name')) throw fail('The first row must have a "Name" column. Use the template');

  const errors = [];
  const valid = [];
  const rows = [];
  sheet.eachRow((row, number) => number > 1 && rows.push([row, number]));
  if (!rows.length) throw fail('The file has no members');
  if (rows.length > MAX_ROWS) throw fail(`At most ${MAX_ROWS} rows can be imported at once`);

  const existing = new Set((await prisma.member.findMany({ where: { templeId: req.temple.id }, select: { name: true, phone: true } })).map(key));

  for (const [row, number] of rows) {
    const input = {};
    let readable = true;
    for (const [i, field, label] of columns) {
      try {
        const value = cellText(row.getCell(i).value, DATES.includes(field));
        if (value !== '') input[field] = CODES.includes(field) ? value.toUpperCase() : value;
      } catch (error) {
        readable = false;
        errors.push({ row: number, field: label, message: error.message });
      }
    }
    if (!readable) continue;
    const parsed = memberImportSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ row: number, field: COLUMNS.find(([f]) => f === issue.path[0])?.[1] ?? '', message: issue.message });
      }
      continue;
    }
    if (existing.has(key(parsed.data))) errors.push({ row: number, field: 'Name', message: 'A member with this name and phone already exists' });
    existing.add(key(parsed.data));
    valid.push(parsed.data);
  }
  if (errors.length) throw fail('Nothing was imported. Correct these rows and try again', errors.slice(0, 200));

  return prisma.$transaction(
    async (tx) => {
      const first = await nextNumbers(tx, req.temple.id, 'M', valid.length);
      const created = await tx.member.createManyAndReturn({
        data: valid.map((m, i) => ({
          ...m,
          dateOfBirth: toDate(m.dateOfBirth),
          joinedOn: toDate(m.joinedOn),
          weddingDate: toDate(m.weddingDate),
          templeId: req.temple.id,
          memberCode: code(req.temple, 'M', first + i),
          createdBy: req.user.id,
        })),
        select: { id: true, memberCode: true, name: true },
      });
      await tx.auditLog.createMany({
        data: created.map((m) => ({ actorId: req.user.id, action: 'member.import', templeId: req.temple.id, entity: 'member', recordId: m.id, after: m, ipAddress: req.ip })),
      });
      return { imported: created.length };
    },
    { timeout: 30_000 },
  );
}
