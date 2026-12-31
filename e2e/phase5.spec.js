import { expect, test } from '@playwright/test';
import { actions, run, setUp } from './helpers';

const id = `C${run()}`;

test('run a two-ticket chit from scheme to settlement', async ({ page, request }) => {
  const { users, post } = await setUp(request, id, { treasurer: 'TREASURER', accountant: 'ACCOUNTANT' });
  await post('/members', { gender: 'MALE', name: 'Anbu Selvan' });
  await post('/members', { gender: 'MALE', name: 'Bala Murugan' });
  const a = actions(page);

  await a.signIn(users.treasurer);
  await a.nav('Chit');
  await expect(page.getByText(/Chit funds are regulated/)).toBeVisible();
  await a.tab('Schemes');
  await a.button('Add scheme');
  await a.fill('Scheme', 'Two month');
  await a.fill('Chit value', '10000');
  await a.fill('Tickets', '2');
  await a.fill('Commission %', '5');
  await a.fill('Maximum discount %', '30');
  await a.save();
  await a.tab('Groups');
  await a.button('Add group');
  await a.fill('Group code', 'G1');
  await a.fill('Group name', 'Monthly group');
  await a.save();
  await page.getByRole('link', { name: 'G1 - Monthly group' }).click();
  for (const [name, count] of [['Anbu', 1], ['Bala', 2]]) {
    await page.getByLabel('Add a member to the next ticket').fill(name);
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await expect(page.getByRole('heading', { name: `Tickets (${count}/2)` })).toBeVisible();
  }
  await a.button('Start the chit');
  await a.button('Confirm');
  const url = page.url();

  const holdAuction = async (bid) => {
    await a.button('Open next auction');
    await a.save();
    if (bid) {
      await a.button('Enter bid');
      await a.fill('Discount', bid);
      await a.save();
    }
    await a.button('Close auction');
    await a.save();
    await a.signOut();
  };
  const collectAndPay = async () => {
    await a.signIn(users.accountant);
    await page.goto(url);
    const collect = page.getByRole('button', { name: 'Collect', exact: true });
    for (let left = 2; left > 0; left -= 1) {
      await expect(collect).toHaveCount(left);
      await collect.first().click();
      await a.save();
    }
    await a.button('Pay prize');
    await a.save();
  };

  await holdAuction('2000');
  await collectAndPay();
  await a.signOut();
  await a.signIn(users.treasurer);
  await page.goto(url);
  await holdAuction();
  await collectAndPay();
  await a.button('Settle and close');
  await a.save();
  await expect(page.getByRole('heading', { name: /Completed/ })).toBeVisible();

  await a.nav('Chit');
  await a.tab('Chit accounts');
  // Only the two commissions of ₹500 remain.
  await expect(page.getByRole('row', { name: /Chit Cash/ }).first()).toContainText('₹1,000.00');
  await a.nav('Accounts');
  await expect(page.getByRole('row', { name: /Chit/ })).toHaveCount(0);
});
