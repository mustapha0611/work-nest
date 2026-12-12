import { type APIRequestContext, type APIResponse } from '@playwright/test';

/**
 * Shared data for the browser journeys.
 *
 * The accounts come from the development seed. The E2E database is reset and
 * reseeded before every run, so both exist and are the only accounts.
 */
export const DEMO = { email: 'demo@worknest.local', password: 'worknest-demo' } as const;
export const TEAMMATE = {
  email: 'teammate@worknest.local',
  password: 'worknest-teammate',
} as const;

/**
 * One saved session per role, written by `auth.setup.ts`.
 *
 * The sign-in limiter allows five attempts per account per 15 minutes, so each
 * role signs in once per run and every test reuses the cookie instead.
 */
export const DEMO_STORAGE_STATE = 'e2e/.auth/demo.json';
export const TEAMMATE_STORAGE_STATE = 'e2e/.auth/teammate.json';

let sequence = 0;

/**
 * A name unique to this test run.
 *
 * Tests share one database and do not reset it between files, so a fixed name
 * would make a second run collide or a test depend on another's leftovers.
 */
export function uniqueName(prefix: string): string {
  sequence += 1;
  return `${prefix} ${Date.now().toString(36)}-${sequence.toString(36)}`;
}

async function readBody<T>(response: APIResponse, expected: number): Promise<T> {
  if (response.status() !== expected) {
    throw new Error(
      `Expected HTTP ${expected}, received ${response.status()}: ${await response.text()}`,
    );
  }

  return (await response.json()) as T;
}

export interface WorkspaceRef {
  id: string;
  name: string;
}

export interface ProjectRef {
  id: string;
  name: string;
}

export interface TaskRef {
  id: string;
  title: string;
}

/** Creates a workspace through the API and returns its id and name. */
export async function createWorkspace(
  request: APIRequestContext,
  name: string = uniqueName('E2E workspace'),
): Promise<WorkspaceRef> {
  const response = await request.post('/api/workspaces', { data: { name } });
  const body = await readBody<{ data: { workspace: WorkspaceRef } }>(response, 201);
  return body.data.workspace;
}

/** Adds an existing account to a workspace. The caller must be an admin or owner. */
export async function addMember(
  request: APIRequestContext,
  workspaceId: string,
  email: string,
  role: 'MEMBER' | 'ADMIN' | 'OWNER' = 'MEMBER',
): Promise<void> {
  const response = await request.post(`/api/workspaces/${workspaceId}/members`, {
    data: { email, role },
  });
  await readBody(response, 201);
}

/** Creates a project through the API; useful when the test is about a later screen. */
export async function createProject(
  request: APIRequestContext,
  workspaceId: string,
  name: string = uniqueName('E2E project'),
): Promise<ProjectRef> {
  const response = await request.post(`/api/workspaces/${workspaceId}/projects`, {
    data: { name },
  });
  const body = await readBody<{ data: { project: ProjectRef } }>(response, 201);
  return body.data.project;
}

export interface TaskInput {
  title?: string;
  status?: 'TODO' | 'IN_PROGRESS' | 'DONE';
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  description?: string;
}

/** Creates a task through the API; useful for list, filter and delete journeys. */
export async function createTask(
  request: APIRequestContext,
  workspaceId: string,
  projectId: string,
  input: TaskInput = {},
): Promise<TaskRef> {
  const response = await request.post(
    `/api/workspaces/${workspaceId}/projects/${projectId}/tasks`,
    {
      data: { title: uniqueName('E2E task'), ...input },
    },
  );
  const body = await readBody<{ data: { task: TaskRef } }>(response, 201);
  return body.data.task;
}
