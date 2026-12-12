import { expect, test } from '@playwright/test';

import { createWorkspace, DEMO_STORAGE_STATE, uniqueName } from './support/fixtures.js';

test.use({ storageState: DEMO_STORAGE_STATE });

/**
 * Workspace journeys.
 *
 * Creating a workspace is the first moment a new account owns something, so it
 * covers the form, the redirect to the new workspace and the empty overview.
 */

test('creates a workspace through the form and opens it', async ({ page }) => {
  const name = uniqueName('Workspace');

  await page.goto('/');
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Create workspace' }).click();

  await expect(page).toHaveURL(/\/workspaces\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText('Owner', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('1 member', { exact: true }).first()).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('No active projects yet.')).toBeVisible();
  await expect(page.getByText('No tasks in active projects yet.')).toBeVisible();
});

test('lists the workspaces the account belongs to', async ({ page }) => {
  const workspace = await createWorkspace(page.request);

  await page.goto('/');

  const link = page.getByRole('link').filter({ hasText: workspace.name });
  await expect(link).toBeVisible();

  await link.click();
  await expect(page.getByRole('heading', { level: 1, name: workspace.name })).toBeVisible();

  // Reloading keeps the workspace page usable; the session state, not a client
  // cache, is what carries the identity.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: workspace.name })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
});
