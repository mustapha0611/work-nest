import { expect, test } from '@playwright/test';

/**
 * Wiring smoke test.
 *
 * It proves the browser reaches the Angular app, the app reaches the API through
 * the proxy, the session cookie survives a round trip and the seeded account
 * works. Product journeys live in the other spec files.
 */

const DEMO_EMAIL = 'demo@worknest.local';
const DEMO_PASSWORD = 'worknest-demo';

test('redirects a signed-out visitor to the login page', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to WorkNest' })).toBeVisible();
});

test('signs in with the seeded demo account', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Your workspaces' })).toBeVisible();
});

test('shows the API error for a wrong password', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
});
