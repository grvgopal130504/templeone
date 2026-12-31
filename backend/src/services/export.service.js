import ExcelJS from 'exceljs';
import { escapeHtml as e, render } from './pdf.service.js';
import { formatINR } from '../utils/words.js';
import { today } from '../utils/money.js';

const dmy = (iso) => String(iso).split('-').reverse().join('-');
const blank = (v) => v === undefined || v === null || v === '';
const raw = (column, value) => (blank(value) ? '' : column.key === 'date' || column.isDate ? dmy(value) : String(value));
// The totals line carries a label in the first column.
const totalRow = ({ columns, totals }) =>
  Object.keys(totals).length ? columns.map((c, i) => (totals[c.key] === undefined ? (i === 0 ? 'Total' : '') : totals[c.key])) : null;

/** Spreadsheets run cells that start with these as formulas. */
export const safeCell = (text) => (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text);
const csvCell = (text) => `"${safeCell(text).replaceAll('"', '""')}"`;

export function toCsv(report) {
  const { columns, rows } = report;
  const total = totalRow(report);
  const lines = [columns.map((c) => c.label), ...rows.map((r) => columns.map((c) => raw(c, r[c.key]))), ...(total ? [total.map(String)] : [])];
  // The BOM makes Excel read Tamil correctly.
  return `﻿${lines.map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export async function toXlsx(report, title) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(title.slice(0, 31));
  sheet.columns = report.columns.map((c) => ({ header: c.label, width: c.money ? 18 : 24, style: c.money ? { numFmt: '#,##0.00' } : {} }));
  const cell = (c, v) => (blank(v) ? null : c.money ? Number(v) : safeCell(raw(c, v)));
  for (const r of report.rows) sheet.addRow(report.columns.map((c) => cell(c, r[c.key])));
  const total = totalRow(report);
  if (total) sheet.addRow(total.map((v, i) => cell(report.columns[i], v))).font = { bold: true };
  sheet.getRow(1).font = { bold: true };
  return Buffer.from(await book.xlsx.writeBuffer());
}

export function toPdf(report, temple, title, { from, to } = {}) {
  const { columns, rows } = report;
  const show = (c, v) => (blank(v) ? '' : c.money ? formatINR(v) : raw(c, v));
  const tr = (cells, tag = 'td') => `<tr>${columns.map((c, i) => `<${tag} style="text-align:${c.money ? 'right' : 'left'}">${e(cells[i])}</${tag}>`).join('')}</tr>`;
  const total = totalRow(report);
  const period = from && to ? `${dmy(from)} to ${dmy(to)}` : from ? `From ${dmy(from)}` : to ? `Up to ${dmy(to)}` : '';
  return render(`
    <h1 style="font-size:16px;margin:0">${e(temple.name)}</h1>
    <h2 style="font-size:13px;margin:4px 0">${e(title)}${report.subtitle ? ` · ${e(report.subtitle)}` : ''}</h2>
    <p style="margin:0 0 8px">${period && `Period: ${period} · `}Printed ${dmy(today())}</p>
    <style>table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:4px;vertical-align:top}thead{display:table-header-group}</style>
    <table><thead>${tr(columns.map((c) => `${c.label} / ${c.labelTa}`), 'th')}</thead><tbody>
    ${rows.map((r) => tr(columns.map((c) => show(c, r[c.key])))).join('')}
    ${total ? tr(total.map((v, i) => (typeof v === 'string' ? v : show(columns[i], v))), 'th') : ''}
    </tbody></table>`, { format: 'A4', landscape: true });
}
