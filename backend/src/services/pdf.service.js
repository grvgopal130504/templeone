import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';
import { fromDate } from '../utils/data.js';
import { filePath, fileType } from '../utils/files.js';
import { formatINR, rupeesInWords } from '../utils/words.js';

// Puppeteer shapes Tamil correctly; it drives a Chrome or Edge already on the machine.
const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

let browser;
async function getBrowser() {
  const executablePath = env.CHROME_PATH || CANDIDATES.find((p) => existsSync(p));
  if (!executablePath) throw new AppError(503, 'PDF_UNAVAILABLE', 'PDF needs Chrome or Edge. Set CHROME_PATH');
  browser ??= puppeteer.launch({ executablePath, headless: true, args: env.CHROME_NO_SANDBOX ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] }).then((b) => {
    b.on('disconnected', () => { browser = undefined; });
    return b;
  });
  return browser.catch((error) => { browser = undefined; throw error; });
}
export async function closePdfBrowser() {
  if (browser) await (await browser).close();
  browser = undefined;
}

const require = createRequire(import.meta.url);
let fonts;
async function fontFaces() {
  const dir = path.dirname(require.resolve('@fontsource/noto-sans-tamil/package.json'));
  fonts ??= Promise.all(
    ['tamil-400', 'tamil-700', 'latin-400', 'latin-700', 'latin-ext-400'].map(async (name) => {
      const [subset, weight] = [name.slice(0, name.lastIndexOf('-')), name.slice(-3)];
      const data = await readFile(path.join(dir, 'files', `noto-sans-tamil-${subset}-${weight}-normal.woff2`));
      const range = subset === 'tamil' ? 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+25CC' : subset === 'latin' ? 'U+0000-00FF,U+2000-206F' : 'U+0100-024F,U+20A0-20C0';
      return `@font-face{font-family:'Noto Tamil';font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${data.toString('base64')})}`;
    }),
  ).then((list) => list.join(''));
  return fonts;
}

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const e = escapeHtml;
const dmy = (iso) => iso.split('-').reverse().join('-');

export async function render(body, { format = 'A5', landscape = false } = {}) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${await fontFaces()}
    body{font-family:'Noto Tamil','Nirmala UI',sans-serif;font-size:12px;color:#14244a;margin:0}
    header{display:flex;gap:14px;align-items:center;border-bottom:3px solid #d4a63a;padding-bottom:10px}
    header img{height:64px;width:64px;object-fit:contain} h1{font-size:18px;margin:0} h2{font-size:14px;margin:12px 0 6px}
    table{width:100%;border-collapse:collapse} td,th{padding:4px 6px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}
    .num{text-align:right} .sign{display:flex;justify-content:space-between;gap:20px;margin-top:48px}
    .sign div{border-top:1px solid #14244a;padding-top:4px;min-width:130px}
    .cancelled{position:fixed;top:40%;left:0;right:0;text-align:center;font-size:56px;color:rgba(200,0,0,.3);transform:rotate(-20deg);font-weight:700}
  </style></head><body>${body}</body></html>`;
  const page = await (await getBrowser()).newPage();
  try {
    await page.setJavaScriptEnabled(false);
    // Nothing is fetched: fonts and logo are embedded.
    await page.setRequestInterception(true);
    page.on('request', (r) => (r.url().startsWith('data:') || r.url() === 'about:blank' ? r.continue() : r.abort()));
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluateHandle('document.fonts.ready');
    return Buffer.from(await page.pdf({ format, landscape, printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } }));
  } finally {
    await page.close();
  }
}

async function letterhead(temple) {
  let logo = '';
  if (temple.logoFile) {
    const data = await readFile(filePath('logos', temple.logoFile)).catch(() => null);
    if (data) logo = `<img alt="" src="data:${fileType(temple.logoFile)};base64,${data.toString('base64')}">`;
  }
  const address = [temple.address, temple.city, temple.district, temple.state, temple.pincode].filter(Boolean).join(', ');
  return `<header>${logo}<div><h1>${e(temple.name)}</h1>${temple.nameTa ? `<h1>${e(temple.nameTa)}</h1>` : ''}<div>${e(address)}</div><div>${e(temple.phone)}</div></div></header>`;
}

const row = (label, value) => (value ? `<tr><th>${label}</th><td>${e(value)}</td></tr>` : '');

const CATEGORY = {
  MONTHLY: 'Monthly Sandha / மாத சந்தா', YEARLY: 'Yearly Sandha / ஆண்டு சந்தா', FESTIVAL: 'Festival contribution / திருவிழா பங்களிப்பு',
  VOLUNTARY: 'Voluntary contribution / விருப்ப பங்களிப்பு',
};
const METHOD = { CASH: 'Cash / ரொக்கம்', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer / வங்கிப் பரிமாற்றம்', CHEQUE: 'Cheque / காசோலை', ONLINE: 'Online / இணையவழி' };

export async function receiptPdf(temple, receipt) {
  const [member, collector] = await Promise.all([
    receipt.memberId ? prisma.member.findUnique({ where: { id: receipt.memberId }, select: { memberCode: true } }) : null,
    prisma.user.findUnique({ where: { id: receipt.collectedBy }, select: { fullName: true } }),
  ]);
  const cancelled = receipt.status === 'CANCELLED';
  return render(`${await letterhead(temple)}
    ${cancelled ? '<div class="cancelled">CANCELLED<br>ரத்து</div>' : ''}
    <h2>Receipt / ரசீது</h2>
    <table>
      ${row('Receipt no. / ரசீது எண்', receipt.receiptNo)}
      ${row('Date / தேதி', dmy(fromDate(receipt.date)))}
      ${row('Received from / பெயர்', receipt.payerName)}
      ${row('Member ID / உறுப்பினர் எண்', member?.memberCode)}
      ${row('In the name of / பெயரில்', receipt.inNameOf)}
      ${row('PAN', receipt.donation?.donorPan)}
      ${row('Towards / வகை', receipt.donation ? [receipt.donation.fund.name, receipt.donation.fund.nameTa].filter(Boolean).join(' / ') : (receipt.sandha?.subscription?.name ?? CATEGORY[receipt.category]))}
      ${row('Amount / தொகை', formatINR(receipt.amount))}
      ${row('In words / எழுத்தில்', rupeesInWords(receipt.amount))}
      ${row('Paid by / செலுத்திய முறை', METHOD[receipt.method])}
      ${row('Reference / குறிப்பு எண்', receipt.reference)}
      ${row('Remarks / குறிப்பு', receipt.remarks)}
      ${row('Collected by / வசூலித்தவர்', collector?.fullName)}
      ${cancelled ? row('Cancelled because / ரத்துக் காரணம்', receipt.cancelReason) : ''}
    </table>
    <div class="sign"><div>Collector / வசூலாளர்</div><div>Authorised signature / அங்கீகரிக்கப்பட்ட கையொப்பம்</div></div>`);
}

export async function paymentVoucher(temple, p) {
  const users = await prisma.user.findMany({ where: { id: { in: [p.paidBy, p.expense.approvedBy] } }, select: { id: true, fullName: true } });
  const name = (id) => e(users.find((u) => u.id === id)?.fullName);
  const { expense } = p;
  return render(`${await letterhead(temple)}
    ${p.status === 'REVERSED' ? '<div class="cancelled">REVERSED<br>ரத்து</div>' : ''}
    <h2>Payment voucher / செலவுச் சீட்டு</h2>
    <table>
      ${row('Voucher no. / சீட்டு எண்', p.voucherNo)}
      ${row('Date / தேதி', dmy(fromDate(p.date)))}
      ${row('Paid to / பெறுபவர்', expense.payeeName)}
      ${row('Towards / வகை', [expense.category.name, expense.category.nameTa].filter(Boolean).join(' / '))}
      ${row('Details / விவரம்', expense.description)}
      ${row('Expense no. / செலவு எண்', expense.refNo)}
      ${row('Bill no. / பில் எண்', expense.billNumber)}
      ${row('Amount / தொகை', formatINR(p.amount))}
      ${row('In words / எழுத்தில்', rupeesInWords(p.amount))}
      ${row('Paid by / செலுத்திய முறை', METHOD[p.method])}
      ${row('Reference / குறிப்பு எண்', p.reference)}
      ${p.status === 'REVERSED' ? row('Reversed because / ரத்துக் காரணம்', p.reverseReason) : ''}
    </table>
    <div class="sign"><div>Paid by<br>${name(p.paidBy)}</div><div>Approved by<br>${name(expense.approvedBy)}</div><div>Received by / பெற்றவர்</div></div>`);
}

/** A simple two-column document, used for chit receipts and vouchers. */
export async function slip(temple, title, rows, signatures, cancelled) {
  return render(`${await letterhead(temple)}
    ${cancelled ? '<div class="cancelled">REVERSED<br>ரத்து</div>' : ''}
    <h2>${e(title)}</h2>
    <table>${rows.map(([label, value]) => row(e(label), value)).join('')}</table>
    <div class="sign">${signatures.map((s) => `<div>${e(s)}</div>`).join('')}</div>`);
}

export async function countingStatement(temple, c) {
  const lines = c.lines.map((l) => `<tr><td>${l.kind === 'NOTE' ? 'Note' : 'Coin'} ₹${l.denomination}</td><td class="num">${l.quantity}</td><td class="num">${formatINR(l.amount)}</td></tr>`).join('');
  const list = (title, items) => (items.length ? `<h2>${title}</h2><table>${items.map((i) => `<tr><td>${e(i)}</td></tr>`).join('')}</table>` : '');
  return render(`${await letterhead(temple)}
    <h2>Hundi counting statement / உண்டியல் எண்ணிக்கை அறிக்கை</h2>
    <table>
      ${row('Reference', c.refNo)}${row('Box', `${c.box.code} - ${c.box.location}`)}${row('Opened', dmy(c.businessDate))}
      ${row('Status', `${c.status} (attempt ${c.attempt})`)}${row('Seal found', `${c.sealFound}${c.sealMismatch ? ` (MISMATCH: ${c.mismatchNote})` : ''}`)}
      ${row('New seal', c.newSealNumber)}${row('Key holders', c.keyHolders)}
    </table>
    <h2>Count / எண்ணிக்கை</h2>
    <table><tr><th>Denomination</th><th class="num">Quantity</th><th class="num">Amount</th></tr>${lines}
      <tr><th colspan="2">Total</th><th class="num">${formatINR(c.cashTotal)}</th></tr></table>
    <div>${rupeesInWords(c.cashTotal)}</div>
    ${list('Exceptions (not in the total)', c.exceptions.map((x) => `${x.kind}: ${x.description}`))}
    ${list('Valuables (not valued)', c.valuables.map((v) => `${v.kind}: ${v.description}${v.weightGrams ? `, ${v.weightGrams} g` : ''} - ${v.custody}`))}
    ${list('Witnesses / சாட்சிகள்', c.witnesses.map((w) => `${w.name}: ______________________`))}
    <div class="sign"><div>Counted by<br>${e(c.names[c.countedBy])}</div><div>Verified by<br>${e(c.names[c.verifiedBy])}</div><div>Trustee</div></div>`);
}
