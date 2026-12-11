import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { createLogger } from '../../lib/logger.js';
import { hashPassword } from '../../lib/password.js';
import { createPrismaClient, disconnectPrismaClient } from '../../lib/prisma.js';
import { resolveTestDatabaseUrl } from './test-env.js';

/**
 * Integration tests for the M9 workspace dashboard.
 *
 * The dashboard is the first endpoint that aggregates across projects and
 * tasks. A mocked Prisma would happily accept a missing `workspaceId` or a
 * forgotten `deletedAt` filter, so these tests drive the real Express stack
 * against PostgreSQL and assert the numbers the SQL produces.
 *
 * Run with `npm run test:db -w backend`, never `npm test`.
 */
const prisma = createPrismaClient(resolveTestDatabaseUrl());

const PASSWORD = 'correct horse battery staple';
const SESSION_TTL_DAYS = 7;

let passwordHash: string;

/** Children first: tasks reference projects, memberships reference workspaces. */
async function resetDatabase(): Promise<void> {
  await prisma.session.deleteMany();
  await prisma.task.deleteMany();
  await prisma.project.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.workspace.deleteMany();
  await prisma.user.deleteMany();
}

function buildApp(): ReturnType<typeof createApp> {
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'error',
    APP_ORIGIN: 'http://localhost:4200',
    DATABASE_URL: resolveTestDatabaseUrl(),
    SESSION_TTL_DAYS: String(SESSION_TTL_DAYS),
  });

  return createApp({ env, logger: createLogger(env.LOG_LEVEL) });
}

function createUser(email: string) {
  return prisma.user.create({
    data: {
      email,
      passwordHash,
      displayName: email.split('@')[0] ?? email,
    },
  });
}

function seedMembership(workspaceId: string, userId: string, role: 'MEMBER' | 'ADMIN' | 'OWNER') {
  return prisma.membership.create({ data: { workspaceId, userId, role } });
}

type Agent = ReturnType<typeof request.agent>;

async function signIn(app: ReturnType<typeof createApp>, email: string): Promise<Agent> {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  expect(response.status).toBe(200);
  return agent;
}

interface DashboardBody {
  projectCounts: { active: number; archived: number };
  taskCounts: { todo: number; inProgress: number; done: number; overdue: number };
  recentTasks: Array<{
    id: string;
    projectId: string;
    projectName: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    assignee: { id: string; displayName: string } | null;
    createdAt: string;
  }>;
}

interface DashboardResponse {
  data: { dashboard: DashboardBody };
}

interface ErrorBody {
  error: { code: string; message: string };
}

interface WorkspaceResponse {
  data: { workspace: { id: string } };
}

interface ProjectResponse {
  data: { project: { id: string } };
}

interface TaskResponse {
  data: { task: { id: string } };
}

async function createWorkspaceAs(agent: Agent, name: string): Promise<string> {
  const response = await agent.post('/api/workspaces').send({ name });
  expect(response.status).toBe(201);
  return (response.body as WorkspaceResponse).data.workspace.id;
}

async function createProjectAs(agent: Agent, workspaceId: string, name: string): Promise<string> {
  const response = await agent.post(`/api/workspaces/${workspaceId}/projects`).send({ name });
  expect(response.status).toBe(201);
  return (response.body as ProjectResponse).data.project.id;
}

async function archiveProjectAs(
  agent: Agent,
  workspaceId: string,
  projectId: string,
): Promise<void> {
  const response = await agent.post(`/api/workspaces/${workspaceId}/projects/${projectId}/archive`);
  expect(response.status).toBe(200);
}

async function createTaskAs(
  agent: Agent,
  workspaceId: string,
  projectId: string,
  body: Record<string, unknown>,
): Promise<string> {
  const response = await agent
    .post(`/api/workspaces/${workspaceId}/projects/${projectId}/tasks`)
    .send(body);
  expect(response.status).toBe(201);
  return (response.body as TaskResponse).data.task.id;
}

async function deleteTaskAs(
  agent: Agent,
  workspaceId: string,
  projectId: string,
  taskId: string,
): Promise<void> {
  const response = await agent.delete(
    `/api/workspaces/${workspaceId}/projects/${projectId}/tasks/${taskId}`,
  );
  expect(response.status).toBe(200);
}

/** A calendar day relative to today in UTC, the same boundary the API uses. */
function utcDayOffset(days: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days))
    .toISOString()
    .slice(0, 10);
}

function dashboardUrl(workspaceId: string): string {
  return `/api/workspaces/${workspaceId}/dashboard`;
}

async function getDashboard(agent: Agent, workspaceId: string): Promise<DashboardBody> {
  const response = await agent.get(dashboardUrl(workspaceId));
  expect(response.status).toBe(200);
  return (response.body as DashboardResponse).data.dashboard;
}

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
  await disconnectPrismaClient();
});

describe('GET /api/workspaces/:workspaceId/dashboard', () => {
  it('returns zero counts and no recent tasks for an empty workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const dashboard = await getDashboard(agent, workspaceId);

    expect(dashboard.projectCounts).toEqual({ active: 0, archived: 0 });
    expect(dashboard.taskCounts).toEqual({ todo: 0, inProgress: 0, done: 0, overdue: 0 });
    expect(dashboard.recentTasks).toEqual([]);
  });

  it('counts projects by status and tasks by status across active projects', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const activeProject = await createProjectAs(agent, workspaceId, 'Active work');
    const archivedProject = await createProjectAs(agent, workspaceId, 'Old work');

    await createTaskAs(agent, workspaceId, activeProject, { title: 'Todo one' });
    await createTaskAs(agent, workspaceId, activeProject, { title: 'Todo two' });
    await createTaskAs(agent, workspaceId, activeProject, {
      title: 'In progress',
      status: 'IN_PROGRESS',
    });
    await createTaskAs(agent, workspaceId, activeProject, { title: 'Done', status: 'DONE' });
    await createTaskAs(agent, workspaceId, archivedProject, { title: 'Archived todo' });

    await archiveProjectAs(agent, workspaceId, archivedProject);

    const dashboard = await getDashboard(agent, workspaceId);

    expect(dashboard.projectCounts).toEqual({ active: 1, archived: 1 });
    // The archived project's task exists but is not live work.
    expect(dashboard.taskCounts).toEqual({ todo: 2, inProgress: 1, done: 1, overdue: 0 });
  });

  it('never counts another workspace’s projects or tasks', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');
    const projectA = await createProjectAs(agent, workspaceA, 'Project A');
    const projectB = await createProjectAs(agent, workspaceB, 'Project B');

    await createTaskAs(agent, workspaceA, projectA, { title: 'A task' });
    await createTaskAs(agent, workspaceB, projectB, { title: 'B task one' });
    await createTaskAs(agent, workspaceB, projectB, { title: 'B task two' });

    const dashboardA = await getDashboard(agent, workspaceA);

    expect(dashboardA.projectCounts).toEqual({ active: 1, archived: 0 });
    expect(dashboardA.taskCounts).toEqual({ todo: 1, inProgress: 0, done: 0, overdue: 0 });
    expect(dashboardA.recentTasks.map((task) => task.title)).toEqual(['A task']);
  });

  it('excludes soft-deleted tasks from the counts and the recent list', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'Keep me' });
    const deletedTask = await createTaskAs(agent, workspaceId, projectId, { title: 'Delete me' });

    await deleteTaskAs(agent, workspaceId, projectId, deletedTask);

    const dashboard = await getDashboard(agent, workspaceId);

    expect(dashboard.taskCounts).toEqual({ todo: 1, inProgress: 0, done: 0, overdue: 0 });
    expect(dashboard.recentTasks.map((task) => task.title)).toEqual(['Keep me']);
  });

  it('counts overdue only for non-done tasks due before today in UTC', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Overdue todo',
      dueDate: utcDayOffset(-1),
    });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Overdue in progress',
      status: 'IN_PROGRESS',
      dueDate: utcDayOffset(-2),
    });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Done late',
      status: 'DONE',
      dueDate: utcDayOffset(-3),
    });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Due today',
      dueDate: utcDayOffset(0),
    });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Due tomorrow',
      dueDate: utcDayOffset(1),
    });
    await createTaskAs(agent, workspaceId, projectId, { title: 'No due date' });

    const dashboard = await getDashboard(agent, workspaceId);

    expect(dashboard.taskCounts.overdue).toBe(2);
    expect(dashboard.taskCounts.todo).toBe(4);
    expect(dashboard.taskCounts.inProgress).toBe(1);
    expect(dashboard.taskCounts.done).toBe(1);
  });

  it('returns the five newest live tasks with project name and assignee', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');

    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const archivedProject = await createProjectAs(agent, workspaceId, 'Project B');

    for (let index = 1; index <= 6; index += 1) {
      await createTaskAs(agent, workspaceId, projectA, {
        title: `Task ${index}`,
        ...(index === 6 ? { assigneeId: member.id } : {}),
      });
    }

    const archivedTask = await createTaskAs(agent, workspaceId, archivedProject, {
      title: 'Archived newest',
    });
    const deletedTask = await createTaskAs(agent, workspaceId, projectA, {
      title: 'Deleted newest',
    });

    await archiveProjectAs(agent, workspaceId, archivedProject);
    await deleteTaskAs(agent, workspaceId, projectA, deletedTask);

    const dashboard = await getDashboard(agent, workspaceId);

    expect(dashboard.recentTasks).toHaveLength(5);
    expect(dashboard.recentTasks.map((task) => task.title)).toEqual([
      'Task 6',
      'Task 5',
      'Task 4',
      'Task 3',
      'Task 2',
    ]);
    expect(dashboard.recentTasks[0]).toMatchObject({
      projectId: projectA,
      projectName: 'Project A',
      status: 'TODO',
      priority: 'MEDIUM',
      dueDate: null,
      assignee: { id: member.id, displayName: 'member' },
    });
    expect(dashboard.recentTasks.map((task) => task.id)).not.toContain(archivedTask);
    expect(dashboard.recentTasks.map((task) => task.id)).not.toContain(deletedTask);
    // The list shape is the public one: no email, session or internal columns.
    expect(dashboard.recentTasks[0]).not.toHaveProperty('createdById');
    expect(dashboard.recentTasks[0]).not.toHaveProperty('deletedAt');
  });

  it('returns 401 UNAUTHENTICATED without a session', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await request(app).get(dashboardUrl(workspaceId));

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 404 WORKSPACE_NOT_FOUND to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    const response = await outsiderAgent.get(dashboardUrl(workspaceId));

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('returns 400 INVALID_REQUEST for a malformed workspace id', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);

    const response = await agent.get('/api/workspaces/not-a-uuid/dashboard');

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});
