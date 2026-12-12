import { expect, test } from '@playwright/test';

import { DEMO } from './support/fixtures.js';

/**
 * Authentication journeys in a real browser.
 *
 * Unit tests can prove the service maps a 401 to a message; only a browser can
 * prove the `HttpOnly` cookie is stored, survives a reload and is revoked by
 * sign-out. These tests run signed out on purpose; the shared demo state is
 * saved by `auth.setup.ts` and must not be the session that gets revoked here.
 */

test('redirects a signed-out visitor to the login page', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to WorkNest' })).toBeVisible();
});

test('shows the API error for invalid credentials', async ({ page }) => {
  await page.goto('/login');

  // An address with no account gets its own limiter key and the same generic
  // response as a wrong password, so this cannot lock the demo account out.
  await page.getByLabel('Email').fill('missing@worknest.local');
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
});

test('keeps the session on reload and revokes it on sign-out', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Email').fill(DEMO.email);
  await page.getByLabel('Password').fill(DEMO.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Your workspaces' })).toBeVisible();

  // A reload proves the cookie is persisted rather than only held in memory by
  // the page that signed in.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your workspaces' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  // The protected route must refuse the revoked session, not just render the
  // login page because the router remembered it.
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});
