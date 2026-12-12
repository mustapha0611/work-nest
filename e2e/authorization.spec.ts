import { expect, test } from '@playwright/test';

import {
  addMember,
  createWorkspace,
  DEMO_STORAGE_STATE,
  TEAMMATE,
  TEAMMATE_STORAGE_STATE,
  uniqueName,
  type WorkspaceRef,
} from './support/fixtures.js';

test.use({ storageState: DEMO_STORAGE_STATE });

/**
 * Role and tenant boundaries, asserted twice.
 *
 * The missing button proves the UI is honest; the `403`/`404` proves the server
 * would refuse the action even if the button were there. Only the second one is
 * a security control.
 */

test('a member cannot create a project, even by calling the API', async ({ page, browser }) => {
  const workspace = await createWorkspace(page.request, 'Shared workspace');
  await addMember(page.request, workspace.id, TEAMMATE.email, 'MEMBER');

  const teammateContext = await browser.newContext({ storageState: TEAMMATE_STORAGE_STATE });
  const teammatePage = await teammateContext.newPage();

  try {
    await teammatePage.goto(`/workspaces/${workspace.id}`);
    await expect(
      teammatePage.getByRole('heading', { level: 1, name: workspace.name }),
    ).toBeVisible();

    // A member sees the workspace and the project list, but not the admin forms.
    await expect(teammatePage.getByText('New project')).toHaveCount(0);
    await expect(teammatePage.getByText('Add a member')).toHaveCount(0);

    const response = await teammatePage.request.post(`/api/workspaces/${workspace.id}/projects`, {
      data: { name: uniqueName('Forbidden project') },
    });

    expect(response.status()).toBe(403);
    expect((await response.json()).error.code).toBe('FORBIDDEN');
  } finally {
    await teammateContext.close();
  }
});

test('a non-member cannot read another workspace', async ({ page, browser }) => {
  const teammateContext = await browser.newContext({ storageState: TEAMMATE_STORAGE_STATE });
  const teammatePage = await teammateContext.newPage();
  let privateWorkspace: WorkspaceRef | undefined;

  try {
    privateWorkspace = await createWorkspace(teammatePage.request, uniqueName('Private workspace'));
  } finally {
    await teammateContext.close();
  }

  if (!privateWorkspace) {
    throw new Error('The teammate workspace was not created.');
  }

  await page.goto(`/workspaces/${privateWorkspace.id}`);
  await expect(page.getByRole('heading', { name: 'Workspace unavailable' })).toBeVisible();
  await expect(page.getByText('Workspace not found, or you no longer have access.')).toBeVisible();

  // 404, not 403: a stranger must not learn that the id is a real workspace.
  const response = await page.request.get(`/api/workspaces/${privateWorkspace.id}`);
  expect(response.status()).toBe(404);
  expect((await response.json()).error.code).toBe('WORKSPACE_NOT_FOUND');
});
