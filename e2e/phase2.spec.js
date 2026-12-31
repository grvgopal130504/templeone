import { expect, test } from '@playwright/test';

// Creates its own organisation and temple, so it can be run repeatedly.
const run = Date.now().toString(36).slice(-5).toUpperCase();

test('set up a temple, register a member and family, seat a trustee', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const nav = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
  const save = () => dialog.getByRole('button', { name: 'Save', exact: true }).click();

  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.SEED_ADMIN_EMAIL);
  await page.getByLabel('Password').fill(process.env.SEED_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();

  await nav('Organisations');
  await page.getByRole('button', { name: 'Add organisation' }).click();
  await dialog.getByLabel('Organisation name').fill(`E2E Trust ${run}`);
  await dialog.getByLabel('Contact person').fill('R. Kumar');
  await dialog.getByLabel('Phone').fill('9840012345');
  await dialog.getByLabel('Town or city').fill('Madurai');
  await dialog.getByLabel('District').fill('Madurai');
  await save();
  await expect(page.getByRole('cell', { name: `E2E Trust ${run}` })).toBeVisible();

  await nav('Temples');
  await page.getByRole('button', { name: 'Add temple' }).click();
  await dialog.getByLabel('Organisation').selectOption({ label: `E2E Trust ${run}` });
  await dialog.getByLabel('Temple code').fill(run);
  await dialog.getByLabel('Name', { exact: true }).fill(`E2E Temple ${run}`);
  await dialog.getByLabel('Name in Tamil').fill('சோதனைக் கோவில்');
  await dialog.getByLabel('Category').selectOption('VINAYAGAR');
  await dialog.getByLabel('Main deity').fill('Vinayagar');
  await dialog.getByLabel('Contact person').fill('R. Kumar');
  await dialog.getByLabel('Phone').fill('9840012345');
  await dialog.getByLabel('Town or city').fill('Madurai');
  await dialog.getByLabel('District').fill('Madurai');
  await save();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel('Current temple')).toContainText(`E2E Temple ${run}`);

  await nav('Members');
  await page.getByRole('button', { name: 'Add member' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('Meena Kumar');
  await dialog.getByLabel('Gender').selectOption('FEMALE');
  await dialog.getByLabel('Phone').fill('9876543210');
  await dialog.getByLabel('Date of birth').fill('1985-04-14');
  await save();
  await expect(page.getByRole('heading', { name: 'Meena Kumar' })).toBeVisible();
  await expect(page.getByText(`${run}-M-000001`)).toBeVisible();
  await expect(page.getByText('14-04-1985')).toBeVisible();

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.getByLabel(/Photo/).setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('img', { name: 'Meena Kumar' })).toBeVisible();

  await nav('Families');
  await page.getByRole('button', { name: 'Add family' }).click();
  await dialog.getByLabel('Family name').fill('Kumar family');
  await dialog.getByLabel('Add person').fill('Meena');
  await dialog.getByRole('button', { name: /Meena Kumar/ }).click();
  await dialog.getByLabel('Family head').selectOption({ label: 'Meena Kumar' });
  await save();
  await expect(page.getByRole('cell', { name: `${run}-F-00001` })).toBeVisible();

  await nav('Committees');
  await page.getByRole('button', { name: 'Add committee' }).click();
  await dialog.getByLabel('Committee name').fill('Board of trustees');
  await save();
  await page.getByRole('button', { name: 'Add to committee' }).click();
  await dialog.getByLabel('Choose a member').fill('Meena');
  await dialog.getByRole('button', { name: /Meena Kumar/ }).click();
  await dialog.getByLabel('Position').fill('Chair');
  await dialog.getByRole('button', { name: 'Add to committee' }).click();
  await expect(page.getByText('Chair')).toBeVisible();

  await nav('Bank accounts');
  await page.getByRole('button', { name: 'Add bank account' }).click();
  await dialog.getByLabel('Bank', { exact: true }).fill('Indian Bank');
  await dialog.getByLabel('Account name').fill('Temple fund');
  await dialog.getByLabel('Account number').fill('123456789012');
  await dialog.getByLabel('IFSC code').fill('IDIB000A001');
  await dialog.getByLabel('Branch').fill('Mylapore');
  await dialog.getByLabel('Authorised signatories').fill('Chair and Treasurer');
  await save();
  await expect(page.getByRole('cell', { name: '123456789012' })).toBeVisible();

  // An auditor sees the records but gets no editing controls.
  const email = `auditor-${run.toLowerCase()}@nexora.local`;
  const password = `E2e-${run}-pass-1`;
  await nav('Temple access');
  await page.getByRole('button', { name: 'Give access' }).click();
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Role').selectOption('AUDITOR');
  await dialog.getByLabel('Full name').fill('E2E Auditor');
  await dialog.getByLabel('Temporary password').fill(password);
  await dialog.getByRole('button', { name: 'Give access' }).click();
  await expect(page.getByRole('cell', { name: email })).toBeVisible();

  await nav('Members');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export to Excel' }).click();
  expect((await downloading).suggestedFilename()).toBe(`${run}-members.xlsx`);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // A temporary password must be replaced first.
  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password', { exact: true }).fill(`${password}-new`);
  await page.getByLabel('Confirm password').fill(`${password}-new`);
  await page.getByRole('button', { name: 'Save' }).click();
  await nav('Members');
  await expect(page.getByRole('cell', { name: 'Meena Kumar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add member' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Organisations' })).toBeHidden();
  await expect(page.getByRole('link', { name: 'Temple access' })).toBeHidden();
  await nav('Bank accounts');
  await expect(page.getByRole('cell', { name: '••••••••9012' })).toBeVisible();
});
