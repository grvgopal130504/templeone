import { expect, test } from '@playwright/test';

// Budget, expense, approval by a second person, payment and voucher.
const run = Date.now().toString(36).slice(-5).toUpperCase();
const PASSWORD = `E2e-${run}-pass-1`;

async function setUp(request) {
  const res = await request.post('/api/v1/auth/login', { data: { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } });
  const token = (await res.json()).data.accessToken;
  const post = async (path, data) => {
    const r = await request.post(`/api/v1${path}`, { data, headers: { Authorization: `Bearer ${token}` } });
    expect(r.ok(), path).toBeTruthy();
    return (await r.json()).data;
  };
  const org = await post('/organisations', { name: `Expense Trust ${run}`, type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' });
  const temple = await post('/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: `X${run}`, name: `Expense Temple ${run}`, nameTa: 'அருள்மிகு சோதனைக் கோவில்' });
  const users = {};
  for (const [key, role] of [['accountant', 'ACCOUNTANT'], ['treasurer', 'TREASURER']]) {
    users[key] = `${key}-${run.toLowerCase()}@nexora.local`;
    await post(`/temples/${temple.id}/users`, { email: users[key], role, fullName: `E2E ${key}`, password: PASSWORD });
    // New accounts must replace their temporary password before they can be used.
    const first = await request.post('/api/v1/auth/login', { data: { email: users[key], password: PASSWORD } });
    const headers = { Authorization: `Bearer ${(await first.json()).data.accessToken}` };
    // The new password must differ, so change away and back to keep one password for the test.
    const away = await request.post('/api/v1/auth/change-password', { headers: headers, data: { currentPassword: PASSWORD, password: `${PASSWORD}-new` } });
    await request.post('/api/v1/auth/change-password', { headers: { Authorization: `Bearer ${(await away.json()).data.accessToken}` }, data: { currentPassword: `${PASSWORD}-new`, password: PASSWORD } });
  }
  return users;
}

test('budget, enter a bill, approve it, pay it and print the voucher', async ({ page, request }) => {
  const users = await setUp(request);
  const dialog = page.getByRole('dialog');
  const nav = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
  const signIn = async (email) => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  };
  const signOut = () => page.getByRole('button', { name: 'Sign out' }).click();

  await page.goto('/login');
  await signIn(users.accountant);
  await nav('Budgets');
  await page.getByRole('button', { name: 'Edit budget' }).click();
  await page.getByLabel('Budget Maintenance').fill('1000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Waiting for approval').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve budget' })).toBeHidden();

  await nav('Expenses');
  await page.getByRole('tab', { name: 'Vendors' }).click();
  await page.getByRole('button', { name: 'Add vendor' }).click();
  await dialog.getByLabel('Vendor').fill('Murugan Electricals');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'Murugan Electricals' })).toBeVisible();

  await page.getByRole('button', { name: 'Add expense' }).click();
  await dialog.getByLabel('Category').selectOption({ label: 'Maintenance' });
  await dialog.getByLabel('Vendor').selectOption({ label: 'Murugan Electricals' });
  await expect(dialog.getByLabel('Paid to')).toBeHidden();
  await dialog.getByLabel('Amount (₹)').fill('1250.75');
  await dialog.getByLabel('Bill number').fill('INV-77');
  await dialog.getByLabel('Description').fill('Lamp wiring');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: /Draft/ })).toBeVisible();
  await page.getByLabel(/Add a bill/).setInputFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 bill') });
  await expect(page.getByRole('button', { name: 'bill.pdf' })).toBeVisible();
  const billDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'bill.pdf' }).click();
  await billDownload;
  await page.getByRole('button', { name: 'Submit for approval' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('heading', { name: /Waiting for approval/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeHidden();
  const url = page.url();
  await signOut();

  await signIn(users.treasurer);
  await nav('Budgets');
  await page.getByRole('button', { name: 'Approve budget' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.locator('main p:visible').first()).toContainText('· Approved');
  await nav('Expenses');
  await page.getByRole('link', { name: new RegExp(`X${run}-E-`) }).click();
  expect(page.url()).toBe(url);
  await expect(page.getByText(/more than what is left/)).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('heading', { name: /Approved, to be paid/ })).toBeVisible();
  // The approver cannot pay; the accountant does.
  await expect(page.getByText(/another person must record the payment/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record payment' })).toBeHidden();
  await signOut();
  await signIn(users.accountant);
  await nav('Expenses');
  await page.getByRole('link', { name: new RegExp(`X${run}-E-`) }).click();
  await page.getByRole('button', { name: 'Record payment' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: /Paid/ })).toBeVisible();
  const voucher = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await (await voucher).saveAs(`test-results/voucher-${run}.pdf`);

  await nav('Budgets');
  await expect(page.getByRole('row', { name: /Maintenance/ })).toContainText('₹1,250.75');
  // The whole screen must also read in Tamil: no untranslated keys.
  await page.getByLabel('Language').selectOption('ta');
  for (const path of ['நிதியாண்டு', 'செலவுகள்']) await expect(page.getByText(new RegExp(path)).first()).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/\b(exp|budget|estatus|error)\.[a-zA-Z]/);
});
