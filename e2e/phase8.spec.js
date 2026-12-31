import { expect, test } from '@playwright/test';
import { actions, run, setUp } from './helpers';

const id = `R${run()}`;

test('live dashboard figures and report download', async ({ page, request }) => {
  const { users, post } = await setUp(request, id, { treasurer: 'TREASURER' });
  const a = actions(page);
  await a.signIn(users.treasurer);

  await a.nav('Collections');
  await a.button('Receive donation');
  await a.fill('Donor name', 'Meena');
  await a.fill('Amount (₹)', '1250');
  await a.button('Save');
  await expect(a.dialog.getByText(/Receipt issued/)).toBeVisible();
  await a.dialog.getByRole('button', { name: 'Close' }).last().click();

  await a.nav('Dashboard');
  await expect(page.getByTestId('figure-donations')).toContainText('₹1,250.00');
  await expect(page.getByTestId('figure-cash')).toContainText('₹1,250.00');
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();

  await a.nav('Reports');
  await page.getByRole('link', { name: /^Donations/ }).click();
  await expect(page.getByRole('region', { name: 'Amount by fund Donut' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Meena/ })).toContainText('₹1,250.00');
  for (const format of ['CSV', 'Excel', 'PDF']) {
    const file = page.waitForEvent('download');
    await a.button(`Download ${format}`);
    expect((await file).suggestedFilename()).toMatch(/^donations\.(csv|xlsx|pdf)$/);
  }
});
