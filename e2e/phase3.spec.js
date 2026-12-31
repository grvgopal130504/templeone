import { expect, test } from '@playwright/test';

// Uses the API to set up a temple, then drives collections and a Hundi count in the browser.
const run = Date.now().toString(36).slice(-5).toUpperCase();
const PASSWORD = `E2e-${run}-pass-1`;

async function setUp(request) {
  const login = async (email, password) => (await (await request.post('/api/v1/auth/login', { data: { email, password } })).json()).data.accessToken;
  const token = await login(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD);
  const post = async (path, data) => {
    const res = await request.post(`/api/v1${path}`, { data, headers: { Authorization: `Bearer ${token}` } });
    expect(res.ok(), path).toBeTruthy();
    return (await res.json()).data;
  };
  const org = await post('/organisations', { name: `Money Trust ${run}`, type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' });
  const temple = await post('/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: `M${run}`, name: `Money Temple ${run}`, nameTa: 'அருள்மிகு சோதனைக் கோவில்', city: 'Madurai' });
  const users = {};
  for (const [key, role] of [['counter', 'COMMITTEE_MEMBER'], ['admin', 'TEMPLE_ADMIN']]) {
    users[key] = `${key}-${run.toLowerCase()}@nexora.local`;
    await post(`/temples/${temple.id}/users`, { email: users[key], role, fullName: `E2E ${key}`, password: PASSWORD });
    // New accounts must replace their temporary password before they can be used.
    const first = await request.post('/api/v1/auth/login', { data: { email: users[key], password: PASSWORD } });
    const headers = { Authorization: `Bearer ${(await first.json()).data.accessToken}` };
    // The new password must differ, so change away and back to keep one password for the test.
    const away = await request.post('/api/v1/auth/change-password', { headers: headers, data: { currentPassword: PASSWORD, password: `${PASSWORD}-new` } });
    await request.post('/api/v1/auth/change-password', { headers: { Authorization: `Bearer ${(await away.json()).data.accessToken}` }, data: { currentPassword: `${PASSWORD}-new`, password: PASSWORD } });
  }
  await post(`/temples/${temple.id}/bank-accounts`, { bankName: 'Indian Bank', accountName: 'Temple', accountNumber: '999988887777', ifsc: 'IDIB000A001', branch: 'Town', signatories: 'Trustee and Treasurer' });
  await post(`/temples/${temple.id}/members`, { name: 'Raja Pillai', gender: 'MALE' });
  return { temple, users };
}

test('collect money, count a Hundi with two people, and see it in the books', async ({ page, request }) => {
  const { temple, users } = await setUp(request);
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
  await signIn(users.admin);

  await nav('Collections');
  await page.getByRole('button', { name: 'Collect Sandha' }).click();
  await dialog.getByLabel('Find a member (optional)').fill('Raja');
  await dialog.getByRole('button', { name: /Raja Pillai/ }).click();
  await dialog.getByLabel('Amount (₹)').fill('1500.50');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText(/Receipt issued/)).toContainText('₹1,500.50');
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'PDF' }).click();
  const receipt = await downloading;
  await receipt.saveAs(`test-results/receipt-${run}.pdf`);
  await dialog.getByRole('button', { name: 'Close' }).last().click();

  await page.getByRole('button', { name: 'Receive donation' }).click();
  await dialog.getByLabel('Fund').selectOption({ label: 'Annadanam' });
  await dialog.getByLabel('Anonymous donor').check();
  await expect(dialog.getByLabel('Donor name')).toBeHidden();
  await dialog.getByLabel('Amount (₹)').fill('200');
  await dialog.getByLabel('Payment method').selectOption('UPI');
  await dialog.getByLabel('Received into').selectOption({ index: 1 });
  await dialog.getByLabel('Transaction reference').fill(`UPI-${run}`);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText(/Receipt issued/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByText('Total of issued receipts')).toContainText('₹1,700.50');

  await page.getByRole('tab', { name: 'Sandha plans and dues' }).click();
  await page.getByRole('button', { name: 'Add Sandha plan' }).click();
  await dialog.getByLabel('Choose a member').fill('Raja');
  await dialog.getByRole('button', { name: /Raja Pillai/ }).click();
  await dialog.getByLabel('Plan name').fill('Monthly Sandha');
  await dialog.getByLabel('Amount (₹)').fill('100');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: '₹100.00', exact: true }).first()).toBeVisible();

  await nav('Hundi');
  await page.getByRole('tab', { name: 'Boxes' }).click();
  await page.getByRole('button', { name: 'Add box' }).click();
  await dialog.getByLabel('Box code').fill('H1');
  await dialog.getByLabel('Seal number').fill('SEAL-1');
  await dialog.getByLabel('Location').fill('Main hall');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'SEAL-1' })).toBeVisible();
  await signOut();

  await signIn(users.counter);
  await nav('Hundi');
  await page.getByRole('button', { name: 'Open a box' }).click();
  await dialog.getByLabel('Seal number found').fill('SEAL-1');
  await dialog.getByLabel('New seal number').fill('SEAL-2');
  await dialog.getByLabel('Key holders present').fill('Treasurer and Trustee');
  await dialog.getByLabel('Witness name 1').fill('Selvi');
  await dialog.getByLabel('Witness name 2').fill('Murugan');
  await dialog.getByRole('button', { name: 'Save' }).click();
  // The counting sheet is used on a phone.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel('Note ₹500').fill('4');
  await page.getByLabel('Coin ₹5', { exact: true }).fill('10');
  await expect(page.getByText('Total: ₹2,050.00')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: 'test-results/counting-sheet-phone.png' });
  await page.getByRole('button', { name: 'Submit count' }).click();
  await expect(page.getByRole('heading', { name: /Counted/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verify' })).toBeHidden();
  const sessionUrl = page.url();
  await page.setViewportSize({ width: 1280, height: 720 });
  await signOut();

  await signIn(users.admin);
  await page.getByLabel('Current temple').selectOption(temple.id);
  await nav('Hundi');
  await page.getByRole('link', { name: new RegExp(`M${run}-H-`) }).click();
  expect(page.url()).toBe(sessionUrl);
  await page.getByRole('button', { name: 'Verify' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: 'Post to accounts' }).click();
  await dialog.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('heading', { name: /Posted/ })).toBeVisible();

  await page.getByLabel(/Bank slip/).setInputFiles({ name: 'slip.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 slip') });
  await expect(page.getByRole('button', { name: 'slip.pdf' })).toBeVisible();
  await page.getByRole('button', { name: 'Record bank deposit' }).click();
  await dialog.getByLabel('Slip number').fill('SLIP-9');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: /Deposited/ })).toBeVisible();
  const statement = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Counting statement (PDF)' }).click();
  await (await statement).saveAs(`test-results/statement-${run}.pdf`);

  await nav('Accounts');
  const row = (name) => page.getByRole('row', { name: new RegExp(name) });
  await expect(row('Cash in Hand')).toContainText('₹1,500.50');
  await expect(row('Hundi Income')).toContainText('₹2,050.00');
  await expect(row('Indian Bank')).toContainText('₹2,250.00');
});
