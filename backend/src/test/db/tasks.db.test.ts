import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { createLogger } from '../../lib/logger.js';
import { hashPassword } from '../../lib/password.js';
import { createPrismaClient, disconnectPrismaClient } from '../../lib/prisma.js';
import { resolveTestDatabaseUrl } from './test-env.js';

/**
 * Integration tests for the M7 task API.
 *
 * Tasks sit two levels below a workspace, so the behaviour worth testing is the
 * chain: membership -> scoped project -> scoped task. A unit test with a mocked
 * Prisma would happily accept an implementation that forgot one of those
 * filters, which is exactly the bug this suite exists to catch.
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

interface TaskBody {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  assignee: { id: string; displayName: string } | null;
  createdBy: { id: string; displayName: string };
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface TaskResponse {
  data: { task: TaskBody };
}

interface TaskListResponse {
  data: { tasks: TaskBody[]; nextCursor: string | null };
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

async function createTaskAs(
  agent: Agent,
  workspaceId: string,
  projectId: string,
  body: Record<string, unknown>,
): Promise<TaskBody> {
  const response = await agent
    .post(`/api/workspaces/${workspaceId}/projects/${projectId}/tasks`)
    .send(body);
  expect(response.status).toBe(201);
  return (response.body as TaskResponse).data.task;
}

function tasksUrl(workspaceId: string, projectId: string, suffix = ''): string {
  return `/api/workspaces/${workspaceId}/projects/${projectId}/tasks${suffix}`;
}

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
  await disconnectPrismaClient();
});

describe('POST /api/workspaces/:workspaceId/projects/:projectId/tasks', () => {
  it('lets an OWNER create a task with defaults and trimmed text', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const response = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: '  Write the brief  ', description: '  First draft  ' });

    expect(response.status).toBe(201);

    const task = (response.body as TaskResponse).data.task;

    expect(task.title).toBe('Write the brief');
    expect(task.description).toBe('First draft');
    expect(task.status).toBe('TODO');
    expect(task.priority).toBe('MEDIUM');
    expect(task.dueDate).toBeNull();
    expect(task.assignee).toBeNull();
    expect(task.createdBy).toEqual({ id: owner.id, displayName: 'owner' });
    expect(task.deletedAt).toBeNull();
    expect(task.projectId).toBe(projectId);
    expect(Number.isNaN(Date.parse(task.createdAt))).toBe(false);

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored?.projectId).toBe(projectId);
    expect(stored?.createdById).toBe(owner.id);
  });

  it('lets a MEMBER create a task and records them as the creator', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');

    const response = await memberAgent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Member task' });

    expect(response.status).toBe(201);
    expect((response.body as TaskResponse).data.task.createdBy.id).toBe(member.id);
  });

  it('stores status, priority, due date and a workspace member as assignee', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');

    const response = await ownerAgent.post(tasksUrl(workspaceId, projectId)).send({
      title: 'Ship it',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      dueDate: '2026-12-24',
      assigneeId: member.id,
    });

    expect(response.status).toBe(201);

    const task = (response.body as TaskResponse).data.task;

    expect(task.status).toBe('IN_PROGRESS');
    expect(task.priority).toBe('URGENT');
    expect(task.dueDate).toBe('2026-12-24');
    expect(task.assignee).toEqual({ id: member.id, displayName: 'member' });

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored?.dueDate?.toISOString()).toBe('2026-12-24T00:00:00.000Z');
  });

  it('rejects an assignee who is not a workspace member and writes nothing', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const response = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Assigned away', assigneeId: outsider.id });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('ASSIGNEE_NOT_MEMBER');
    expect(await prisma.task.count()).toBe(0);
  });

  it('rejects an assignee who belongs only to another workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const other = await createUser('other@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');
    const projectA = await createProjectAs(agent, workspaceA, 'Project A');

    await seedMembership(workspaceB, other.id, 'MEMBER');

    const response = await agent
      .post(tasksUrl(workspaceA, projectA))
      .send({ title: 'Cross-tenant assignee', assigneeId: other.id });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('ASSIGNEE_NOT_MEMBER');
    expect(await prisma.task.count()).toBe(0);
  });

  it('rejects a deactivated member as assignee', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    await prisma.user.update({
      where: { id: member.id },
      data: { deactivatedAt: new Date() },
    });

    const response = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Former colleague', assigneeId: member.id });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('ASSIGNEE_NOT_MEMBER');
  });

  it('returns 404 WORKSPACE_NOT_FOUND to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    const response = await outsiderAgent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Not yours' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('returns 404 PROJECT_NOT_FOUND for a project in another workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');
    const projectB = await createProjectAs(agent, workspaceB, 'Project B');

    const response = await agent
      .post(tasksUrl(workspaceA, projectB))
      .send({ title: 'Wrong workspace' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('refuses to add tasks to an archived project', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Old project');

    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    const response = await agent.post(tasksUrl(workspaceId, projectId)).send({ title: 'Too late' });

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('PROJECT_ARCHIVED');
    expect(await prisma.task.count()).toBe(0);
  });

  it('rejects invalid titles, descriptions, dates and enums', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const shortTitle = await agent.post(tasksUrl(workspaceId, projectId)).send({ title: 'x' });
    const longTitle = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'a'.repeat(201) });
    const longDescription = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Valid title', description: 'a'.repeat(2001) });
    const impossibleDate = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Valid title', dueDate: '2026-02-31' });
    const badStatus = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Valid title', status: 'BLOCKED' });
    const badPriority = await agent
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Valid title', priority: 'CRITICAL' });

    for (const response of [
      shortTitle,
      longTitle,
      longDescription,
      impossibleDate,
      badStatus,
      badPriority,
    ]) {
      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    }

    expect(await prisma.task.count()).toBe(0);
  });

  it('returns 400 for malformed ids and 401 without a session', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const malformed = await agent.post(tasksUrl(workspaceId, 'not-a-uuid')).send({ title: 'Nope' });
    const anonymous = await request(app)
      .post(tasksUrl(workspaceId, projectId))
      .send({ title: 'Anonymous' });

    expect(malformed.status).toBe(400);
    expect((malformed.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    expect(anonymous.status).toBe(401);
    expect((anonymous.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
    expect(await prisma.task.count()).toBe(0);
  });
});

describe('GET /api/workspaces/:workspaceId/projects/:projectId/tasks', () => {
  it('lists tasks newest first and includes every status by default', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'First' });
    await createTaskAs(agent, workspaceId, projectId, { title: 'Second', status: 'DONE' });

    const response = await agent.get(tasksUrl(workspaceId, projectId));

    expect(response.status).toBe(200);

    const tasks = (response.body as TaskListResponse).data.tasks;

    expect(tasks.map((task) => task.title)).toEqual(['Second', 'First']);
  });

  it('filters by status and priority', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'Todo high', priority: 'HIGH' });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Done low',
      status: 'DONE',
      priority: 'LOW',
    });

    const done = await agent.get(tasksUrl(workspaceId, projectId, '?status=DONE'));
    const high = await agent.get(tasksUrl(workspaceId, projectId, '?priority=HIGH'));

    expect((done.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Done low',
    ]);
    expect((high.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Todo high',
    ]);
  });

  it('filters by me, unassigned and a specific assignee', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');

    await createTaskAs(ownerAgent, workspaceId, projectId, { title: 'Unassigned' });
    await createTaskAs(ownerAgent, workspaceId, projectId, {
      title: 'Owner task',
      assigneeId: owner.id,
    });
    await createTaskAs(ownerAgent, workspaceId, projectId, {
      title: 'Member task',
      assigneeId: member.id,
    });

    const mine = await ownerAgent.get(tasksUrl(workspaceId, projectId, '?assignee=me'));
    const unassigned = await ownerAgent.get(
      tasksUrl(workspaceId, projectId, '?assignee=unassigned'),
    );
    const memberTasks = await ownerAgent.get(
      tasksUrl(workspaceId, projectId, `?assignee=${member.id}`),
    );

    expect((mine.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Owner task',
    ]);
    expect((unassigned.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Unassigned',
    ]);
    expect((memberTasks.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Member task',
    ]);
  });

  it('never includes deleted tasks or another project’s tasks', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const projectB = await createProjectAs(agent, workspaceId, 'Project B');

    const visible = await createTaskAs(agent, workspaceId, projectA, { title: 'Visible' });
    const deleted = await createTaskAs(agent, workspaceId, projectA, { title: 'Deleted' });

    await createTaskAs(agent, workspaceId, projectB, { title: 'Other project' });
    await agent.delete(tasksUrl(workspaceId, projectA, `/${deleted.id}`));

    const response = await agent.get(tasksUrl(workspaceId, projectA));

    expect((response.body as TaskListResponse).data.tasks.map((task) => task.id)).toEqual([
      visible.id,
    ]);
  });

  it('lets a MEMBER list and returns 404 to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const outsiderAgent = await signIn(app, outsider.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    await createTaskAs(ownerAgent, workspaceId, projectId, { title: 'Shared' });

    const memberResponse = await memberAgent.get(tasksUrl(workspaceId, projectId));
    const outsiderResponse = await outsiderAgent.get(tasksUrl(workspaceId, projectId));

    expect(memberResponse.status).toBe(200);
    expect((memberResponse.body as TaskListResponse).data.tasks).toHaveLength(1);
    expect(outsiderResponse.status).toBe(404);
    expect((outsiderResponse.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('rejects unknown filters with 400', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const badStatus = await agent.get(tasksUrl(workspaceId, projectId, '?status=BLOCKED'));
    const badAssignee = await agent.get(tasksUrl(workspaceId, projectId, '?assignee=everyone'));

    expect(badStatus.status).toBe(400);
    expect(badAssignee.status).toBe(400);
  });
});

describe('GET /api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId', () => {
  it('returns a task to a MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const task = await createTaskAs(ownerAgent, workspaceId, projectId, {
      title: 'Read me',
      description: 'Detail',
    });

    const response = await memberAgent.get(tasksUrl(workspaceId, projectId, `/${task.id}`));

    expect(response.status).toBe(200);
    expect((response.body as TaskResponse).data.task.title).toBe('Read me');
  });

  it('returns 404 TASK_NOT_FOUND for another project’s task', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const projectB = await createProjectAs(agent, workspaceId, 'Project B');

    const taskInB = await createTaskAs(agent, workspaceId, projectB, { title: 'B task' });

    const response = await agent.get(tasksUrl(workspaceId, projectA, `/${taskInB.id}`));

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('TASK_NOT_FOUND');
  });

  it('returns 404 for a deleted task and 400 for a malformed id', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');
    const task = await createTaskAs(agent, workspaceId, projectId, { title: 'Gone soon' });

    await agent.delete(tasksUrl(workspaceId, projectId, `/${task.id}`));

    const deleted = await agent.get(tasksUrl(workspaceId, projectId, `/${task.id}`));
    const malformed = await agent.get(tasksUrl(workspaceId, projectId, '/not-a-uuid'));

    expect(deleted.status).toBe(404);
    expect((deleted.body as ErrorBody).error.code).toBe('TASK_NOT_FOUND');
    expect(malformed.status).toBe(400);
    expect((malformed.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('PATCH /api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId', () => {
  it('lets a MEMBER change status and priority', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const task = await createTaskAs(ownerAgent, workspaceId, projectId, { title: 'Move me' });

    const response = await memberAgent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ status: 'IN_PROGRESS', priority: 'HIGH' });

    expect(response.status).toBe(200);

    const updated = (response.body as TaskResponse).data.task;

    expect(updated.status).toBe('IN_PROGRESS');
    expect(updated.priority).toBe('HIGH');

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored?.status).toBe('IN_PROGRESS');
  });

  it('clears description, due date and assignee with null', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');
    const task = await createTaskAs(agent, workspaceId, projectId, {
      title: 'Full task',
      description: 'Detail',
      dueDate: '2026-12-24',
      assigneeId: owner.id,
    });

    const response = await agent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ description: null, dueDate: null, assigneeId: null });

    expect(response.status).toBe(200);

    const updated = (response.body as TaskResponse).data.task;

    expect(updated.description).toBeNull();
    expect(updated.dueDate).toBeNull();
    expect(updated.assignee).toBeNull();
  });

  it('changes the assignee to another member and rejects an outsider', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const task = await createTaskAs(agent, workspaceId, projectId, { title: 'Assign me' });

    const assigned = await agent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ assigneeId: member.id });
    const rejected = await agent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ assigneeId: outsider.id });

    expect(assigned.status).toBe(200);
    expect((assigned.body as TaskResponse).data.task.assignee?.id).toBe(member.id);
    expect(rejected.status).toBe(400);
    expect((rejected.body as ErrorBody).error.code).toBe('ASSIGNEE_NOT_MEMBER');

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored?.assigneeId).toBe(member.id);
  });

  it('rejects an empty body and an impossible due date', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');
    const task = await createTaskAs(agent, workspaceId, projectId, { title: 'Original' });

    const empty = await agent.patch(tasksUrl(workspaceId, projectId, `/${task.id}`)).send({});
    const badDate = await agent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ dueDate: '2026-13-01' });

    expect(empty.status).toBe(400);
    expect(badDate.status).toBe(400);
  });

  it('returns 404 for another project’s task and leaves it unchanged', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const projectB = await createProjectAs(agent, workspaceId, 'Project B');
    const taskInB = await createTaskAs(agent, workspaceId, projectB, { title: 'B task' });

    const response = await agent
      .patch(tasksUrl(workspaceId, projectA, `/${taskInB.id}`))
      .send({ title: 'Hijacked' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('TASK_NOT_FOUND');

    const stored = await prisma.task.findUnique({ where: { id: taskInB.id } });

    expect(stored?.title).toBe('B task');
  });

  it('refuses to change tasks in an archived project', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Old project');
    const task = await createTaskAs(agent, workspaceId, projectId, { title: 'Frozen' });

    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    const response = await agent
      .patch(tasksUrl(workspaceId, projectId, `/${task.id}`))
      .send({ status: 'DONE' });

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('PROJECT_ARCHIVED');
  });
});

describe('DELETE /api/workspaces/:workspaceId/projects/:projectId/tasks/:taskId', () => {
  it('lets an ADMIN soft-delete a task, keeping the row', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, admin.id, 'ADMIN');
    const task = await createTaskAs(ownerAgent, workspaceId, projectId, { title: 'Delete me' });

    const response = await adminAgent.delete(tasksUrl(workspaceId, projectId, `/${task.id}`));

    expect(response.status).toBe(200);
    expect((response.body as TaskResponse).data.task.deletedAt).not.toBeNull();

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored).not.toBeNull();
    expect(stored?.deletedAt).not.toBeNull();

    const list = await adminAgent.get(tasksUrl(workspaceId, projectId));
    const read = await adminAgent.get(tasksUrl(workspaceId, projectId, `/${task.id}`));

    expect((list.body as TaskListResponse).data.tasks).toHaveLength(0);
    expect(read.status).toBe(404);
  });

  it('refuses a MEMBER with 403 and leaves the row alive', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');
    const projectId = await createProjectAs(ownerAgent, workspaceId, 'Website');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const task = await createTaskAs(ownerAgent, workspaceId, projectId, { title: 'Guarded' });

    const response = await memberAgent.delete(tasksUrl(workspaceId, projectId, `/${task.id}`));

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.task.findUnique({ where: { id: task.id } });

    expect(stored?.deletedAt).toBeNull();
  });

  it('answers 404 on a second delete', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');
    const task = await createTaskAs(agent, workspaceId, projectId, { title: 'Once' });

    const first = await agent.delete(tasksUrl(workspaceId, projectId, `/${task.id}`));
    const second = await agent.delete(tasksUrl(workspaceId, projectId, `/${task.id}`));

    expect(first.status).toBe(200);
    expect(second.status).toBe(404);
    expect((second.body as ErrorBody).error.code).toBe('TASK_NOT_FOUND');
  });

  it('returns 404 for another project’s task and 409 for an archived project', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const projectB = await createProjectAs(agent, workspaceId, 'Project B');
    const taskInB = await createTaskAs(agent, workspaceId, projectB, { title: 'B task' });
    const taskInA = await createTaskAs(agent, workspaceId, projectA, { title: 'A task' });

    const crossProject = await agent.delete(tasksUrl(workspaceId, projectA, `/${taskInB.id}`));

    await prisma.project.update({
      where: { id: projectA },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    const archived = await agent.delete(tasksUrl(workspaceId, projectA, `/${taskInA.id}`));

    expect(crossProject.status).toBe(404);
    expect((crossProject.body as ErrorBody).error.code).toBe('TASK_NOT_FOUND');
    expect(archived.status).toBe(409);
    expect((archived.body as ErrorBody).error.code).toBe('PROJECT_ARCHIVED');

    const stored = await prisma.task.findUnique({ where: { id: taskInA.id } });

    expect(stored?.deletedAt).toBeNull();
  });
});

describe('GET /api/workspaces/:workspaceId/projects/:projectId/tasks search and pagination', () => {
  it('pages newest first with a cursor and no duplicates', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'First' });
    const second = await createTaskAs(agent, workspaceId, projectId, { title: 'Second' });
    const third = await createTaskAs(agent, workspaceId, projectId, { title: 'Third' });

    const firstPage = await agent.get(tasksUrl(workspaceId, projectId, '?limit=2'));
    const firstBody = firstPage.body as TaskListResponse;

    expect(firstPage.status).toBe(200);
    expect(firstBody.data.tasks.map((task) => task.title)).toEqual(['Third', 'Second']);
    expect(firstBody.data.nextCursor).toBe(second.id);

    const secondPage = await agent.get(
      tasksUrl(workspaceId, projectId, `?limit=2&cursor=${firstBody.data.nextCursor}`),
    );
    const secondBody = secondPage.body as TaskListResponse;

    expect(secondBody.data.tasks.map((task) => task.title)).toEqual(['First']);
    expect(secondBody.data.nextCursor).toBeNull();
    expect(third.id).not.toBe(second.id);
  });

  it('searches title and description case-insensitively and skips deleted tasks', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'Alpha task' });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Beta task',
      description: 'Needs a needle',
    });
    const deleted = await createTaskAs(agent, workspaceId, projectId, { title: 'Alpha deleted' });

    await agent.delete(tasksUrl(workspaceId, projectId, `/${deleted.id}`));

    const byTitle = await agent.get(tasksUrl(workspaceId, projectId, '?q=ALPHA'));
    const byDescription = await agent.get(tasksUrl(workspaceId, projectId, '?q=NEEDLE'));

    expect((byTitle.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Alpha task',
    ]);
    expect((byDescription.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Beta task',
    ]);
  });

  it('composes search with status and assignee filters', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    await createTaskAs(agent, workspaceId, projectId, { title: 'Ship docs', status: 'DONE' });
    await createTaskAs(agent, workspaceId, projectId, {
      title: 'Ship code',
      status: 'TODO',
      assigneeId: owner.id,
    });

    const done = await agent.get(tasksUrl(workspaceId, projectId, '?q=ship&status=DONE'));
    const mine = await agent.get(tasksUrl(workspaceId, projectId, '?q=ship&assignee=me'));

    expect((done.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Ship docs',
    ]);
    expect((mine.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Ship code',
    ]);
  });

  it('never searches another project', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectA = await createProjectAs(agent, workspaceId, 'Project A');
    const projectB = await createProjectAs(agent, workspaceId, 'Project B');

    await createTaskAs(agent, workspaceId, projectA, { title: 'Alpha mine' });
    await createTaskAs(agent, workspaceId, projectB, { title: 'Alpha secret' });

    const response = await agent.get(tasksUrl(workspaceId, projectA, '?q=alpha'));

    expect((response.body as TaskListResponse).data.tasks.map((task) => task.title)).toEqual([
      'Alpha mine',
    ]);
  });

  it('rejects an invalid q, limit or cursor', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const projectId = await createProjectAs(agent, workspaceId, 'Website');

    const emptyQuery = await agent.get(tasksUrl(workspaceId, projectId, '?q='));
    const zeroLimit = await agent.get(tasksUrl(workspaceId, projectId, '?limit=0'));
    const overLimit = await agent.get(tasksUrl(workspaceId, projectId, '?limit=101'));
    const badCursor = await agent.get(tasksUrl(workspaceId, projectId, '?cursor=not-a-uuid'));

    for (const response of [emptyQuery, zeroLimit, overLimit, badCursor]) {
      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    }
  });
});
