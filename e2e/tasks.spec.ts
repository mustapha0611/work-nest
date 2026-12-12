import { expect, test, type Page } from '@playwright/test';

import {
  createProject,
  createTask,
  createWorkspace,
  DEMO_STORAGE_STATE,
  type ProjectRef,
  type WorkspaceRef,
} from './support/fixtures.js';

test.use({ storageState: DEMO_STORAGE_STATE });

async function openProject(page: Page, workspace: WorkspaceRef, project: ProjectRef) {
  await page.goto(`/workspaces/${workspace.id}/projects/${project.id}`);
  await expect(page.getByRole('heading', { level: 1, name: project.name })).toBeVisible();
}

function taskRow(page: Page, title: string) {
  return page.getByRole('listitem').filter({ hasText: title });
}

test('creates a task with priority and shows it in the list', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Task workspace');
  const project = await createProject(page.request, workspace.id, 'Task project');
  await openProject(page, workspace, project);

  const title = 'Write the launch checklist';
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Description (optional)').fill('Cover rollout, rollback and owners.');
  await page.locator('#task-form-priority').selectOption('HIGH');
  await page.getByRole('button', { name: 'Create task' }).click();

  const row = taskRow(page, title);
  await expect(row).toBeVisible();
  await expect(row.getByLabel('Status')).toHaveValue('TODO');
  await expect(row.getByLabel('Priority')).toHaveValue('HIGH');
  await expect(row.getByText('Unassigned', { exact: false })).toBeVisible();
});

test('updates a task status and filters by it', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Filter workspace');
  const project = await createProject(page.request, workspace.id, 'Filter project');
  const done = await createTask(page.request, workspace.id, project.id, { title: 'Ship it' });
  await createTask(page.request, workspace.id, project.id, { title: 'Still queued' });

  await openProject(page, workspace, project);

  const doneRow = taskRow(page, done.title);
  await doneRow.getByLabel('Status').selectOption('DONE');

  // Wait for the badge, not the select: the native select shows the chosen
  // value immediately, while the list reload that follows is still in flight.
  await expect(doneRow.locator('[wn-badge]').filter({ hasText: 'Done' })).toBeVisible();

  await page.locator('#task-filter-status').selectOption('DONE');
  await expect(doneRow).toBeVisible();
  await expect(taskRow(page, 'Still queued')).toHaveCount(0);
});

test('soft-deletes a task and removes it from the list', async ({ page }) => {
  const workspace = await createWorkspace(page.request, 'Delete workspace');
  const project = await createProject(page.request, workspace.id, 'Delete project');
  const task = await createTask(page.request, workspace.id, project.id, {
    title: 'Temporary work',
  });

  await openProject(page, workspace, project);

  const row = taskRow(page, task.title);
  await expect(row).toBeVisible();

  await row.getByRole('button', { name: 'Delete', exact: true }).click();
  await row.getByRole('button', { name: 'Confirm delete' }).click();
  await expect(row).toHaveCount(0);

  const response = await page.request.get(
    `/api/workspaces/${workspace.id}/projects/${project.id}/tasks?status=all&priority=all&assignee=any`,
  );
  expect(response.status()).toBe(200);

  const body = (await response.json()) as { data: { tasks: { title: string }[] } };
  expect(body.data.tasks.map((item) => item.title)).not.toContain(task.title);

  const detail = await page.request.get(
    `/api/workspaces/${workspace.id}/projects/${project.id}/tasks/${task.id}`,
  );
  expect(detail.status()).toBe(404);
});
