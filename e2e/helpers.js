import { expect } from '@playwright/test';

export const run = () => Date.now().toString(36).slice(-5).toUpperCase();
export const PASSWORD = 'E2e-Pass-phrase-42';

/** Creates a temple with one user per role through the API. */
export async function setUp(request, id, roles) {
  const res = await request.post('/api/v1/auth/login', { data: { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD } });
  const token = (await res.json()).data.accessToken;
  const post = async (path, data) => {
    const r = await request.post(`/api/v1${path}`, { data, headers: { Authorization: `Bearer ${token}` } });
    expect(r.ok(), path).toBeTruthy();
    return (await r.json()).data;
  };
  const org = await post('/organisations', { name: `Trust ${id}`, type: 'TRUST', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu' });
  const temple = await post('/temples', { mainDeity: 'Vinayagar', contactPerson: 'R. Kumar', phone: '9840012345', city: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', organisationId: org.id, code: `T${id}`, name: `Temple ${id}`, nameTa: 'அருள்மிகு சோதனைக் கோவில்' });
  const users = {};
  for (const [key, role] of Object.entries(roles)) {
    users[key] = `${key}-${id.toLowerCase()}@nexora.local`;
    await post(`/temples/${temple.id}/users`, { email: users[key], role, fullName: `E2E ${key}`, password: PASSWORD });
    // New accounts must replace their temporary password before they can be used.
    const first = await request.post('/api/v1/auth/login', { data: { email: users[key], password: PASSWORD } });
    const token = (await first.json()).data.accessToken;
    // The new password must differ, so change away and back to keep one password for the test.
    const away = await request.post('/api/v1/auth/change-password', { headers: { Authorization: `Bearer ${token}` }, data: { currentPassword: PASSWORD, password: `${PASSWORD}-new` } });
    await request.post('/api/v1/auth/change-password', { headers: { Authorization: `Bearer ${(await away.json()).data.accessToken}` }, data: { currentPassword: `${PASSWORD}-new`, password: PASSWORD } });
  }
  return { temple, users, post: (path, data) => post(`/temples/${temple.id}${path}`, data) };
}

export function actions(page) {
  const dialog = page.getByRole('dialog');
  return {
    dialog,
    nav: (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click(),
    tab: (name) => page.getByRole('tab', { name }).click(),
    button: (name) => page.getByRole('button', { name, exact: true }).click(),
    fill: (label, value) => dialog.getByLabel(label, { exact: true }).fill(value),
    save: async (label = 'Save') => {
      await dialog.getByRole('button', { name: label, exact: true }).click();
      await expect(dialog).toBeHidden();
    },
    signIn: async (email) => {
      await page.goto('/login');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
    },
    signOut: () => page.getByRole('button', { name: 'Sign out' }).click(),
  };
}
