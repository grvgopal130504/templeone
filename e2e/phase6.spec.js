import { expect, test } from '@playwright/test';
import { actions, run, setUp } from './helpers';

const id = `F${run()}`;

test('plan a festival, record sponsor money and an event, settle it', async ({ page, request }) => {
  const { users } = await setUp(request, id, { treasurer: 'TREASURER' });
  const a = actions(page);
  await a.signIn(users.treasurer);
  await a.nav('Festivals');
  await a.button('Add festival');
  await a.fill('Festival', 'Aadi Festival');
  await a.save();
  await a.button('Add sponsor');
  await a.fill('Name', 'Lakshmi Stores');
  await a.fill('Pledged', '5000');
  await a.save();
  await a.button('Edit budget');
  await page.getByLabel('Budget Festival').fill('8000');
  await a.button('Save');
  await expect(page.getByRole('row', { name: /^Festival/ })).toContainText('₹8,000.00');
  const url = page.url();

  await a.nav('Collections');
  await a.button('Receive donation');
  await a.dialog.getByLabel('Festival').selectOption({ label: 'Aadi Festival' });
  await a.dialog.getByLabel('Sponsor').selectOption({ index: 1 });
  await a.fill('Donor name', 'Lakshmi Stores');
  await a.fill('Amount (₹)', '5000');
  await a.button('Save');
  await expect(a.dialog.getByText(/Receipt issued/)).toBeVisible();
  await a.dialog.getByRole('button', { name: 'Close' }).last().click();

  await a.nav('Festivals');
  await a.tab('Calendar');
  await a.button('Add event');
  await a.fill('Event', 'Flag hoisting');
  await a.fill('Time', '06:30');
  await a.save();
  await expect(page.getByRole('cell', { name: 'Flag hoisting' })).toBeVisible();

  await page.goto(url);
  await expect(page.getByRole('row', { name: /Lakshmi Stores/ }).first()).toContainText('₹5,000.00');
  await a.button('Settle festival');
  await a.button('Confirm');
  await expect(page.getByRole('heading', { name: /Settled/ })).toBeVisible();
});
