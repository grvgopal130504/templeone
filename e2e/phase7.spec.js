import { expect, test } from '@playwright/test';
import { actions, run, setUp } from './helpers';

const id = `A${run()}`;

test('opening balance voucher approved by a second person shows in the books', async ({ page, request }) => {
  const { users } = await setUp(request, id, { accountant: 'ACCOUNTANT', treasurer: 'TREASURER' });
  const a = actions(page);
  await a.signIn(users.accountant);
  await a.nav('Accounts');
  await a.tab('Vouchers');
  await a.button('New voucher');
  await a.dialog.getByLabel('Type').selectOption('OPENING');
  await a.dialog.getByLabel('Narration').fill('Balances on hand');
  await a.dialog.getByLabel('Account 1').selectOption({ label: 'Cash in Hand' });
  await a.fill('Debit 1', '25000');
  await a.save();
  await expect(page.getByRole('cell', { name: 'Waiting approval' })).toBeVisible();
  await a.signOut();

  await a.signIn(users.treasurer);
  await a.nav('Accounts');
  await a.tab('Vouchers');
  await a.button('Approve');
  await expect(page.getByRole('cell', { name: 'Posted' })).toBeVisible();

  await a.tab('Cash count');
  await a.button('Record cash count');
  await a.fill('Cash counted', '25000');
  await a.save();

  await a.nav('Reports');
  await page.getByRole('link', { name: /^Balance sheet/ }).click();
  await expect(page.getByRole('row', { name: /Total assets/ })).toContainText('₹25,000.00');
  await page.getByRole('link', { name: 'All reports' }).click();
  await page.getByRole('link', { name: /^Cash book/ }).click();
  await expect(page.getByRole('row', { name: /Balances on hand/ })).toContainText('₹25,000.00');
});
