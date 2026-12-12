import { expect, test, type Page } from '@playwright/test';

import {
  createProject,
  createWorkspace,
  DEMO_STORAGE_STATE,
  type WorkspaceRef,
} from './support/fixtures.js';

test.use({ storageState: DEMO_STORAGE_STATE });

async function openWorkspace(page: Page, workspace: WorkspaceRef) {
  await page.goto(`/workspaces/${workspace.id}`);
  await expect(page.getByRole('heading', { level: 1, name: workspace.name })).toBeVisible();
}

function projectRow(page: Page, name: string) {
  return page.getByRole('listitem').filter({ hasText: name });
}

test('creates a project and opens its task list', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Project workspace');
  await openWorkspace(page, workspace);

  const name = 'Website redesign';
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Description (optional)').fill('Marketing site refresh.');
  await page.getByRole('button', { name: 'Create project' }).click();

  const link = page.getByRole('link', { name });
  await expect(link).toBeVisible();
  await expect(projectRow(page, name).getByText('Active', { exact: true })).toBeVisible();

  await link.click();

  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByText('Marketing site refresh.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();
  await expect(page.getByText('No tasks yet. Create the first one.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New task' })).toBeVisible();
});

test('rejects a project name shorter than two characters', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Validation workspace');
  await openWorkspace(page, workspace);

  await page.getByLabel('Name').fill('x');
  await page.getByRole('button', { name: 'Create project' }).click();

  await expect(page.getByText('Use at least 2 characters.')).toBeVisible();
  await expect(page.getByText('No active projects yet.')).toBeVisible();
});

test('archives and restores a project', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Archive workspace');
  const project = await createProject(page.request, workspace.id, 'Lifecycle project');
  await openWorkspace(page, workspace);

  const row = projectRow(page, project.name);
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Archive', exact: true }).click();
  await row.getByRole('button', { name: 'Confirm archive' }).click();

  // The default list is active-only, so archiving removes the row.
  await expect(row).toHaveCount(0);

  await page.getByLabel('Show').selectOption('archived');
  await expect(row).toBeVisible();
  await expect(row.getByText('Archived', { exact: true })).toBeVisible();

  await row.getByRole('button', { name: 'Restore', exact: true }).click();
  await row.getByRole('button', { name: 'Confirm restore' }).click();
  await expect(row).toHaveCount(0);

  await page.getByLabel('Show').selectOption('active');
  await expect(row).toBeVisible();
  await expect(row.getByText('Active', { exact: true })).toBeVisible();
});
