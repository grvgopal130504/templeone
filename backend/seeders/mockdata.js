// Mock data for every menu (at least five entries each), loaded through the real API.
// For trying the system out only: posted money cannot be deleted afterwards.
//   npm run mockdata      (the database must be migrated and seeded)
// Everything goes into its own temple, code MOCK, so existing temples are left alone.
import { randomUUID } from 'node:crypto';

if (process.env.NODE_ENV === 'production') {
  console.error('Mock data is not loaded into a production system.');
  process.exit(1);
}

process.env.FORCE_PASSWORD_CHANGE = 'false';
process.env.LOG_LEVEL = 'warn';
process.env.AUTH_RATE_LIMIT = '1000';
process.env.API_RATE_LIMIT = '100000';
const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/config/db.js');

const PASSWORD = process.env.MOCK_PASSWORD || 'Temple@Demo2026';
const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const [YEAR, MONTH] = DAY.split('-').map(Number);
const FY_START = `${MONTH >= 4 ? YEAR : YEAR - 1}-04-01`;
/** The 10th of the month `n` months back, kept inside this financial year and not in the future. */
const ago = (n, day = 10) => {
  const date = new Date(Date.UTC(YEAR, MONTH - 1 - n, day)).toISOString().slice(0, 10);
  return date > DAY ? DAY : date < FY_START ? FY_START : date;
};
const ahead = (days) => new Date(Date.parse(DAY) + days * 86_400_000).toISOString().slice(0, 10);
const key = () => randomUUID();

if (await prisma.temple.findFirst({ where: { code: 'MOCK' } })) {
  console.log('The mock temple (code MOCK) already exists, so nothing was changed.');
  await prisma.$disconnect();
  process.exit(0);
}

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
const tokens = {};

async function call(who, method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tokens[who] && { Authorization: `Bearer ${tokens[who]}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${who} ${method} ${path} → ${JSON.stringify(json.error)}`);
  return json.data;
}
/** A one-pixel image standing in for the scanned bank slip that a deposit requires. */
async function attachSlip(who, path) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpAIQAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), 'slip.png');
  const res = await fetch(`${base}${path}?entity=DEPOSIT_SLIP`, { method: 'POST', headers: { Authorization: `Bearer ${tokens[who]}` }, body: form });
  if (!res.ok) throw new Error(`Bank slip upload → ${await res.text()}`);
}
async function signIn(who, email, password) {
  tokens[who] = (await call(who, 'POST', '/auth/login', { email, password })).accessToken;
}

try {
  await signIn('admin', process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD);

  console.log('Organisations and temples…');
  const orgs = [];
  for (const [i, [name, type, city]] of [
    ['Arulmigu Temples Trust', 'TRUST', 'Madurai'], ['Sri Meenakshi Seva Sangam', 'SOCIETY', 'Madurai'], ['Kongu Aranilayam Trust', 'TRUST', 'Coimbatore'],
    ['Cauvery Delta Temple Board', 'BOARD', 'Thanjavur'], ['Pandya Nadu Heritage Trust', 'PRIVATE', 'Tirunelveli'],
  ].entries()) {
    const details = { name, type, registrationNumber: `TN/${type}/${1001 + i}`, registrationDate: '2015-04-01', contactPerson: ['R. Kumar', 'S. Lakshmi', 'M. Selvam', 'K. Priya', 'T. Murugan'][i], phone: `984001000${i}`, city, district: city, state: 'Tamil Nadu' };
    orgs.push((await call('admin', 'GET', '/organisations')).find((o) => o.name === name) ?? (await call('admin', 'POST', '/organisations', details)));
  }
  const deityOf = (name) => {
    const [category, mainDeity] = [['SHIVA', 'Sivan'], ['VISHNU', 'Perumal'], ['AMMAN', 'Amman'], ['MURUGAN', 'Murugan'], ['VINAYAGAR', 'Vinayagar'], ['VINAYAGAR', 'Pillaiyar']]
      .find(([, d]) => name.includes(d === 'Sivan' ? 'Siva' : d)) ?? ['VILLAGE', 'Kaval Deivam'];
    return { category, mainDeity };
  };
  const makeTemple = async (organisationId, code, name, nameTa, city) =>
    (await prisma.temple.findFirst({ where: { code } })) ?? call('admin', 'POST', '/temples', { organisationId, code, name, nameTa, city, district: city, state: 'Tamil Nadu', contactPerson: 'R. Kumar', phone: '9840012345', darshanHours: '6 AM – 12 PM, 4 PM – 8.30 PM', ...deityOf(name) });
  for (const [i, [code, name, nameTa, city]] of [
    ['MOCK2', 'Sri Meenakshi Amman Kovil', 'ஸ்ரீ மீனாட்சி அம்மன் கோவில்', 'Madurai'],
    ['MOCK3', 'Sri Subramaniya Swamy Kovil', 'ஸ்ரீ சுப்பிரமணிய சுவாமி கோவில்', 'Erode'],
    ['MOCK4', 'Sri Ranganathar Kovil', 'ஸ்ரீ ரங்கநாதர் கோவில்', 'Trichy'],
    ['MOCK5', 'Sri Mariamman Kovil', 'ஸ்ரீ மாரியம்மன் கோவில்', 'Thanjavur'],
  ].entries()) await makeTemple(orgs[i + 1].id, code, name, nameTa, city);
  // The temple that holds the mock data. A second run stops when it exists.
  const temple = await makeTemple(orgs[0].id, 'MOCK', 'Arulmigu Vinayagar Temple (mock data)', 'அருள்மிகு விநாயகர் ஆலயம் (மாதிரி)', 'Chennai');
  const t = `/temples/${temple.id}`;
  const post = (who, path, body = {}) => call(who, 'POST', t + path, body);
  const put = (who, path, body) => call(who, 'PUT', t + path, body);
  const get = (who, path) => call(who, 'GET', t + path);

  console.log('User accounts and temple access…');
  // Separate duties: whoever enters money never approves it.
  for (const [who, role, fullName] of [
    ['treasurer', 'TREASURER', 'Mock Treasurer'], ['accountant', 'ACCOUNTANT', 'Mock Accountant'], ['trustee', 'TRUSTEE', 'Mock Trustee'],
    ['agent', 'COLLECTION_AGENT', 'Mock Collection Agent'], ['counter', 'COMMITTEE_MEMBER', 'Mock Committee Member'], ['auditor', 'AUDITOR', 'Mock Auditor'],
  ]) {
    const email = `${who}@mock.nexora.com`;
    await post('admin', '/users', { email, role, fullName, password: PASSWORD, phone: '9840055555', note: 'Sample access', ...(role === 'AUDITOR' && { validUntil: '2030-03-31' }) });
    await prisma.user.update({ where: { email }, data: { mustChangePassword: false, designation: fullName.replace('Mock ', '') } });
    await signIn(who, email, PASSWORD);
  }

  console.log('Bank accounts…');
  const banks = [];
  for (const [bankName, accountName, accountNumber, isChit] of [
    ['Indian Bank', 'Temple General', '100020003001', false], ['State Bank of India', 'Annadanam Fund', '100020003002', false],
    ['Canara Bank', 'Building Fund', '100020003003', false], ['Indian Overseas Bank', 'Festival Fund', '100020003004', false],
    ['Indian Bank', 'Temple Chit', '900080007005', true],
  ]) banks.push(await post('admin', '/bank-accounts', { bankName, accountName, accountNumber, ifsc: 'IDIB000M001', branch: 'Mylapore', isChit, accountType: isChit ? 'CURRENT' : 'SAVINGS', signatories: 'Anbu Selvan and Bharathi Raman', openedOn: '2024-04-01' }));
  const [bank] = banks;
  const chitBank = banks[4];

  console.log('Members, families and committees…');
  const members = [];
  for (const [i, [name, gender]] of [
    ['Anbu Selvan', 'MALE'], ['Bharathi Raman', 'MALE'], ['Chitra Devi', 'FEMALE'], ['Dinesh Kumar', 'MALE'], ['Ezhil Arasi', 'FEMALE'],
    ['Ganesan Pillai', 'MALE'], ['Hema Latha', 'FEMALE'], ['Ilango Mani', 'MALE'], ['Janaki Ammal', 'FEMALE'], ['Karthik Raja', 'MALE'],
  ].entries()) {
    members.push(await post('admin', '/members', { name, gender, guardianName: 'R. Subramanian', maritalStatus: i % 3 ? 'MARRIED' : 'SINGLE', occupation: ['Farmer', 'Teacher', 'Trader', 'Engineer'][i % 4], nakshatram: ['ASHWINI', 'ROHINI', 'POOSAM', 'HASTHAM', 'REVATHI'][i % 5], rasi: ['MESHAM', 'RISHABAM', 'KADAGAM', 'KANNI', 'MEENAM'][i % 5], bloodGroup: ['O+', 'A+', 'B+'][i % 3], phone: `98400000${String(i).padStart(2, '0')}`, city: 'Chennai', state: 'Tamil Nadu', pincode: '600004', joinedOn: ago(i % 6) }));
  }
  for (let i = 0; i < 5; i += 1) {
    await post('admin', '/families', {
      name: `${members[i].name.split(' ')[0]} family`, address: `${i + 1}, Sannidhi Street`, city: 'Chennai', phone: `984000010${i}`, kulaDeivam: ['Karuppasamy', 'Ayyanar', 'Muneeswaran', 'Angala Parameswari', 'Muthumariamman'][i], gothram: 'Siva Gothram', nativePlace: ['Madurai', 'Thanjavur', 'Theni', 'Salem', 'Karur'][i], headMemberId: members[i].id,
      members: [{ memberId: members[i].id }, { memberId: members[i + 5].id, relationship: 'Relative' }],
    });
  }
  for (const [i, [name, kind]] of [
    ['Board of Trustees', 'TRUSTEE_BOARD'], ['Festival Committee', 'COMMITTEE'], ['Annadanam Committee', 'COMMITTEE'],
    ['Renovation Committee', 'COMMITTEE'], ['Audit Committee', 'COMMITTEE'],
  ].entries()) {
    const committee = await post('admin', '/committees', { name, kind, description: `${name} of the temple`, formedOn: FY_START, meetingFrequency: kind === 'TRUSTEE_BOARD' ? 'MONTHLY' : 'QUARTERLY', resolutionNumber: `RES-${i + 1}` });
    await post('admin', `/committees/${committee.id}/members`, { memberId: members[i].id, position: 'President', startDate: FY_START });
    await post('admin', `/committees/${committee.id}/members`, { memberId: members[i + 5].id, position: 'Secretary', startDate: FY_START });
  }

  console.log('Accounts and vouchers…');
  for (const [code, name, type, description] of [
    ['4900', 'Hall Rent', 'INCOME', 'Marriage hall and community hall rent'], ['4910', 'Prasadam Sales', 'INCOME', 'Counter sale of prasadam'],
    ['5900', 'Cleaning Charges', 'EXPENSE', 'Temple premises and tank cleaning'], ['5910', 'Printing and Stationery', 'EXPENSE', 'Notices, receipt books and stationery'],
    ['2900', 'Caution Deposits', 'LIABILITY', 'Refundable deposits held for hall bookings'],
  ]) await post('treasurer', '/accounts', { code, name, type, description });
  const accounts = await get('accountant', '/accounts');
  const named = (name) => accounts.find((a) => a.name === name).id;
  const ledgerOf = (b) => accounts.find((a) => a.name.startsWith(b.bankName) && a.name.endsWith(b.accountNumber.slice(-4))).id;
  const voucher = async (type, date, narration, debit, credit, amount, approve = true) => {
    const party = { RECEIPT: 'S. Murugan', PAYMENT: 'Sri Cleaning Services', CONTRA: 'Temple cashier', JOURNAL: 'Ganesh Printers' }[type];
    const v = await post('accountant', '/vouchers', { type, date, narration, partyName: party, referenceNo: `REF-${type.slice(0, 3)}-${amount}`, referenceDate: date, lines: [{ accountId: debit, debit: amount }, { accountId: credit, credit: amount }] });
    if (approve) await post('trustee', `/vouchers/${v.id}/approve`);
  };
  const opening = await post('accountant', '/vouchers', {
    type: 'OPENING', date: FY_START, narration: 'Opening balances',
    lines: [{ accountId: named('Cash in Hand'), debit: '60000' }, ...banks.slice(0, 4).map((b, i) => ({ accountId: ledgerOf(b), debit: String(200000 - i * 40000) }))],
  });
  await post('trustee', `/vouchers/${opening.id}/approve`);
  for (let n = 4; n >= 0; n -= 1) {
    await voucher('RECEIPT', ago(n, 3), 'Marriage hall rent', named('Cash in Hand'), named('Hall Rent'), String(6000 + n * 500));
  }
  await voucher('PAYMENT', ago(3), 'Cleaning contract', named('Cleaning Charges'), named('Cash in Hand'), '2500');
  await voucher('CONTRA', ago(2), 'Cash deposited to bank', ledgerOf(bank), named('Cash in Hand'), '15000');
  await voucher('JOURNAL', ago(1), 'Printing bill adjusted against deposit', named('Printing and Stationery'), named('Caution Deposits'), '1200');
  await voucher('PAYMENT', ago(0), 'Cleaning material (waiting for approval)', named('Cleaning Charges'), named('Cash in Hand'), '900', false);

  console.log('Donation funds, donors, Sandha and collections…');
  // Listing first creates the three default funds, which only happens while there are none.
  await get('treasurer', '/funds');
  for (const [name, nameTa, kind] of [['Festival fund', 'திருவிழா நிதி', 'FESTIVAL'], ['Goshala fund', 'கோசாலை நிதி', 'SPECIAL']]) {
    await post('treasurer', '/funds', { name, nameTa, kind, isRestricted: true, description: `Offerings towards the ${name.toLowerCase()}`, targetAmount: '100000', startDate: ago(5, 1), endDate: DAY });
  }
  const funds = await get('treasurer', '/funds');
  const gift = (extra) => post('agent', '/donations', { date: DAY, method: 'CASH', fundId: funds[0].id, idempotencyKey: key(), inNameOf: 'Family of the donor', remarks: 'Annual offering', ...extra });
  const donors = ['Lakshmi Stores', 'Sri Murugan Textiles', 'Saravana Jewellers', 'Annai Traders', 'Velan Agencies', 'Meena Sundaram', 'Ravi Shankar'];
  for (const [i, donorName] of donors.entries()) {
    const upi = i % 3 === 1;
    await gift({
      amount: String(1001 + i * 750), donorName, donorPhone: `90000000${String(i).padStart(2, '0')}`, donorEmail: `donor${i + 1}@mock.nexora.com`, donorPan: `ABCDE${String(1000 + i)}F`, date: ago(i % 6), fundId: funds[i % funds.length].id,
      ...(upi && { method: 'UPI', reference: `UPI-MOCK-${i}`, bankAccountId: bank.id }),
    });
  }
  await gift({ amount: '750', anonymous: true, date: ago(1) });
  await gift({ amount: '1100', memberId: members[2].id, date: ago(2) });
  const collectors = await get('treasurer', '/subscription-collectors');
  for (let i = 0; i < 6; i += 1) {
    const amount = 100 + i * 50;
    const plan = await post('treasurer', '/subscriptions', { memberId: members[i].id, kind: 'MONTHLY', name: 'Monthly Sandha', amount: String(amount), startDate: ago(5, 1), collectionDay: 5 + i, remarks: 'Collect in the evening', collectorId: collectors[i % collectors.length]?.id });
    await post('agent', '/sandha', { subscriptionId: plan.id, date: ago(i % 4), amount: String(amount * 2), method: 'CASH', idempotencyKey: key() });
  }

  console.log('Festivals and events…');
  const categories = await get('treasurer', '/expense-categories');
  const category = (name) => (categories.find((c) => c.name.startsWith(name)) ?? categories[0]).id;
  const festivals = [];
  for (const [i, [name, nameTa, days]] of [
    ['Vinayagar Chathurthi', 'விநாயகர் சதுர்த்தி', -90], ['Navaratri', 'நவராத்திரி', -60], ['Karthigai Deepam', 'கார்த்திகை தீபம்', -20],
    ['Pongal Festival', 'பொங்கல் விழா', 16], ['Thai Poosam', 'தைப்பூசம்', 30],
  ].entries()) {
    const date = ahead(days);
    const festival = await post('treasurer', '/festivals', { name, nameTa, startDate: date, endDate: date, venue: 'Temple premises', coordinatorName: members[i].name, coordinatorPhone: `960000000${i}`, expectedDevotees: 500 + i * 250, permissionNumber: `PERM/${i + 1}/2026` });
    festivals.push(festival);
    await put('treasurer', `/festivals/${festival.id}/budget`, { lines: [{ categoryId: category('Festival'), amount: String(15000 + i * 2000) }, { categoryId: category('Pooja'), amount: '5000' }] });
    const sponsor = await post('treasurer', `/festivals/${festival.id}/sponsors`, { name: donors[i], pledged: String(8000 + i * 1000), item: ['Flowers', 'Annadanam', 'Lighting', 'Music', 'Prasadam'][i] });
    await post('treasurer', `/festivals/${festival.id}/volunteers`, { name: members[i].name, duty: 'Annadanam', shift: 'Morning' });
    await post('treasurer', '/events', { festivalId: festival.id, name: `${name} procession`, date, startTime: '18:00', venue: 'Temple car street', inCharge: members[i].name });
    await gift({ amount: String(5000 + i * 500), donorName: donors[i], festivalId: festival.id, sponsorId: sponsor.id, date: ago(Math.max(0, 3 - i)) });
  }

  console.log('Vendors, expenses and budget…');
  const vendors = [];
  for (const [name, kind] of [['Murugan Flowers', 'SUPPLIER'], ['Sivachariyar Priest', 'PRIEST'], ['Kumaran Electricals', 'SUPPLIER'], ['Selvi (sweeper)', 'EMPLOYEE'], ['Annapoorna Stores', 'SUPPLIER']]) {
    vendors.push(await post('accountant', '/vendors', { name, kind, phone: `9500000${String(vendors.length).padStart(3, '0')}`, contactPerson: 'R. Mani', serviceType: ['Flowers', 'Pooja services', 'Electrical work', 'Cleaning', 'Provisions'][vendors.length], bankName: 'State Bank of India', accountNumber: `3000000000${vendors.length}`, ifsc: 'SBIN0001234', upiId: `vendor${vendors.length + 1}@oksbi` }));
  }
  await put('treasurer', '/budgets', {
    date: DAY,
    lines: [['Pooja', '6000'], ['Festival', '8000'], ['Maintenance', '7000'], ['Electricity', '6000'], ['Priest', '12000'], ['Staff', '9000'], ['Purchases', '7000']]
      .map(([name, amount]) => ({ categoryId: category(name), amount, note: 'Based on last year and current rates' })),
    remarks: 'Prepared for the committee meeting',
  });
  await post('trustee', `/budgets/${(await get('trustee', '/budgets')).budget.id}/approve`, { resolutionNumber: 'RES-12', resolutionDate: DAY });
  // [category, vendor, what for, amount, months ago, how far it goes, festival]
  for (const [name, vendor, description, amount, n, until, festivalId] of [
    ['Pooja', 0, 'Daily flowers', '3500', 5, 'PAID'], ['Priest', 1, 'Monthly honorarium', '8000', 4, 'PAID'],
    ['Electricity', 2, 'Electricity bill', '4200', 3, 'PAID'], ['Staff', 3, 'Cleaning salary', '6000', 2, 'PAID'],
    ['Purchases', 4, 'Pooja provisions', '5200', 1, 'PAID'], ['Festival', 0, 'Festival flowers', '3800', 1, 'PAID', festivals[0].id],
    ['Maintenance', 2, 'Sound system repair', '2600', 0, 'APPROVED'], ['Pooja', 4, 'Oil and camphor', '1800', 0, 'SUBMITTED'],
    ['Maintenance', 2, 'Gopuram lights', '7500', 0, 'DRAFT'], ['Other', 0, 'Duplicate bill', '900', 0, 'REJECTED'],
  ]) {
    const date = ago(n, 8);
    const e = await post('accountant', '/expenses', { date, categoryId: category(name), vendorId: vendors[vendor].id, description, amount, festivalId, dueDate: DAY, priority: n % 3 ? 'NORMAL' : 'URGENT', requestedBy: 'Temple committee', remarks: 'Checked against the estimate' });
    if (until !== 'DRAFT') await post('accountant', `/expenses/${e.id}/submit`);
    if (until === 'REJECTED') await post('trustee', `/expenses/${e.id}/reject`, { reason: 'Already paid' });
    if (until === 'PAID' || until === 'APPROVED') await post('trustee', `/expenses/${e.id}/approve`);
    if (until === 'PAID') await post('accountant', `/expenses/${e.id}/payments`, { date, amount, method: 'CASH', idempotencyKey: key() });
  }

  console.log('Hundi…');
  const boxes = [];
  for (const [i, location] of ['Main sannidhi', 'Amman sannidhi', 'Murugan sannidhi', 'Entrance', 'Annadanam hall'].entries()) {
    boxes.push(await post('admin', '/hundi/boxes', { code: `H${i + 1}`, location, sealNumber: `SEAL-${i}01`, purpose: ['GENERAL', 'ANNADANAM', 'TIRUPPANI'][i % 3], openingFrequency: ['MONTHLY', 'WEEKLY', 'QUARTERLY'][i % 3], installedOn: ago(5, 1), remarks: 'Stainless steel, two locks' }));
  }
  // The last box is only counted, so one session is waiting for verification.
  for (const [i, box] of boxes.entries()) {
    const date = ago(boxes.length - 1 - i, 6);
    const session = await post('counter', '/hundi/collections', {
      boxId: box.id, openedAt: `${date}T05:00:00+05:30`, sealFound: `SEAL-${i}01`, newSealNumber: `SEAL-${i}02`, keyHolders: members[0].name,
      witnesses: [{ name: members[1].name }, { name: members[3].name }],
    });
    const lines = [{ kind: 'NOTE', denomination: 500, quantity: 10 + i * 3 }, { kind: 'NOTE', denomination: 100, quantity: 40 + i * 5 }];
    await put('counter', `/hundi/collections/${session.id}/count`, { lines, exceptions: [] });
    if (i === boxes.length - 1) continue;
    await post('treasurer', `/hundi/collections/${session.id}/verify`);
    await post('treasurer', `/hundi/collections/${session.id}/post`);
    const total = lines.reduce((sum, l) => sum + l.denomination * l.quantity, 0);
    await attachSlip('treasurer', `${t}/hundi/collections/${session.id}/attachments`);
    await post('treasurer', `/hundi/collections/${session.id}/deposit`, { bankAccountId: bank.id, amount: String(total), date, slipNumber: `SLIP-${i + 1}` });
  }

  console.log('Chit…');
  for (let i = 0; i < 5; i += 1) {
    const value = 25000 * (i + 1);
    const scheme = await post('treasurer', '/chit/schemes', { name: `Chit ${value.toLocaleString('en-IN')}`, chitValue: String(value), tickets: 5, commissionPercent: '5', maxDiscountPercent: '30', dividendMethod: 'CURRENT', roundingUnit: '1' });
    const group = await post('treasurer', '/chit/groups', { schemeId: scheme.id, code: `CH${i + 1}`, name: `Group ${i + 1}`, startDate: ago(2), foremanName: 'R. Subramanian', auctionDay: 10 + i, auctionPlace: 'Temple office', registrationNumber: `CHIT/MDU/${100 + i}`, registrationDate: ago(3), remarks: 'Auction after the evening pooja' });
    for (let m = 0; m < 5; m += 1) await post('treasurer', `/chit/groups/${group.id}/tickets`, { memberId: members[(i + m) % members.length].id });
    await post('treasurer', `/chit/groups/${group.id}/activate`);
    for (const [n, ticket] of (await get('treasurer', `/chit/groups/${group.id}`)).members.entries()) {
      await call('treasurer', 'PATCH', `${t}/chit/tickets/${ticket.id}`, { nomineeName: `Nominee ${n + 1}`, nomineeRelation: 'Spouse', nomineePhone: `970000000${n}` });
    }
    const auction = await post('treasurer', `/chit/groups/${group.id}/auctions`, { date: ago(1) });
    const { members: tickets } = await get('treasurer', `/chit/groups/${group.id}`);
    await post('treasurer', `/chit/auctions/${auction.id}/bids`, { ticketId: tickets[0].id, discount: String(value * 0.1) });
    await post('treasurer', `/chit/auctions/${auction.id}/close`);
    // The last group is only part collected, so there is money still to come in.
    const paying = (await get('treasurer', `/chit/groups/${group.id}`)).members.slice(0, i === 4 ? 2 : 5);
    for (const ticket of paying) {
      await post('accountant', `/chit/tickets/${ticket.id}/payments`, { date: ago(1), method: 'UPI', reference: `CHIT-${i}-${ticket.id.slice(0, 8)}`, bankAccountId: chitBank.id, amount: ticket.outstanding, idempotencyKey: key() });
    }
    if (i < 4) await post('accountant', `/chit/auctions/${auction.id}/payout`, { date: ago(0), method: 'UPI', reference: `PRIZE-${i + 1}`, bankAccountId: chitBank.id, guarantor: members[9].name });
  }

  console.log('Cash counts and bank reconciliation…');
  const cash = await prisma.account.findUnique({ where: { templeId_systemKey: { templeId: temple.id, systemKey: 'CASH' } } });
  for (let n = 4; n >= 0; n -= 1) {
    const date = ago(n, 28);
    const { _sum } = await prisma.journalEntryLine.aggregate({ where: { templeId: temple.id, accountId: cash.id, entry: { date: { lte: new Date(date) } } }, _sum: { debit: true, credit: true } });
    await post('accountant', '/cash-counts', { date, counted: _sum.debit.minus(_sum.credit).toFixed(2) });

    const at = `/reconciliation?bankAccountId=${bank.id}&date=${date}`;
    const open = (await get('accountant', at)).lines.filter((l) => !l.clearedOn);
    // The latest entry is left uncleared, as on a real statement.
    for (const line of n === 0 ? open.slice(0, -1) : open) await put('accountant', `/reconciliation/lines/${line.id}`, { clearedOn: line.date });
    const { expected } = await get('accountant', at);
    await post('accountant', '/reconciliation', { bankAccountId: bank.id, date, statementBalance: Number(expected).toFixed(2), statementRef: `STMT-${date.slice(0, 7)}`, remarks: 'Matched with the bank passbook' });
  }

  // Count what each menu now shows; fewer than five is a failure.
  const size = async (path, pick = (d) => d) => pick(await get('admin', path)).length;
  const counts = {
    Organisations: (await call('admin', 'GET', '/organisations')).length,
    Temples: (await call('admin', 'GET', '/temples')).length,
    Committees: await size('/committees'),
    'Bank accounts': await size('/bank-accounts'),
    'Temple access': await size('/users'),
    Members: await size('/members'),
    Families: await size('/families'),
    Collections: await size('/receipts'),
    Sandha: await size('/subscriptions'),
    'Donation funds': await size('/funds'),
    Donors: await size('/donors'),
    'Hundi boxes': await size('/hundi/boxes'),
    'Hundi counts': await size('/hundi/collections'),
    Expenses: await size('/expenses'),
    Vendors: await size('/vendors'),
    'Budget lines': await size('/budgets', (d) => d.lines.filter((l) => Number(l.budgeted))),
    'Chit schemes': await size('/chit/schemes'),
    'Chit groups': await size('/chit/groups'),
    Festivals: await size('/festivals'),
    Accounts: await size('/accounts'),
    Vouchers: await size('/vouchers'),
    'Cash counts': await size('/cash-counts'),
    'Bank reconciliations': await size(`/reconciliation?bankAccountId=${bank.id}`, (d) => d.history),
    Reports: await size('/reports'),
    'User accounts': (await call('admin', 'GET', '/users')).length,
  };
  console.table(counts);
  const short = Object.entries(counts).filter(([, n]) => n < 5);
  if (short.length) throw new Error(`Fewer than five entries: ${short.map(([name]) => name).join(', ')}`);

  console.log(`\nMock data loaded. Choose "${temple.name}" in the temple list at the top.`);
  console.log(`Other sign-ins: treasurer|accountant|trustee|agent|counter|auditor@mock.nexora.com, password ${PASSWORD}`);
} catch (error) {
  console.error(`\nMock data stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  server.close();
  await prisma.$disconnect();
}
