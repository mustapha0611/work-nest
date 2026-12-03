import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { createLogger } from '../../lib/logger.js';
import { hashPassword } from '../../lib/password.js';
import { createPrismaClient, disconnectPrismaClient } from '../../lib/prisma.js';
import { resolveTestDatabaseUrl } from './test-env.js';

/**
 * Integration tests for the M6 project API.
 *
 * The behaviour that matters — workspace scoping, the role gate and
 * archive-vs-delete — lives in the seams between middleware, service and
 * PostgreSQL, so these drive the real Express stack against a real database.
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

interface ProjectBody {
  id: string;
  name: string;
  description: string | null;
  status: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProjectResponse {
  data: { project: ProjectBody };
}

interface ProjectListResponse {
  data: { projects: ProjectBody[]; nextCursor: string | null };
}

interface ErrorBody {
  error: { code: string; message: string };
}

interface WorkspaceResponse {
  data: { workspace: { id: string } };
}

async function createWorkspaceAs(agent: Agent, name: string): Promise<string> {
  const response = await agent.post('/api/workspaces').send({ name });
  expect(response.status).toBe(201);
  return (response.body as WorkspaceResponse).data.workspace.id;
}

async function createProjectAs(
  agent: Agent,
  workspaceId: string,
  body: { name: string; description?: string },
): Promise<ProjectBody> {
  const response = await agent.post(`/api/workspaces/${workspaceId}/projects`).send(body);
  expect(response.status).toBe(201);
  return (response.body as ProjectResponse).data.project;
}

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
  await disconnectPrismaClient();
});

describe('POST /api/workspaces/:workspaceId/projects', () => {
  it('lets an OWNER create a project scoped to the workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: '  Website redesign  ', description: '  Q1 launch  ' });

    expect(response.status).toBe(201);

    const project = (response.body as ProjectResponse).data.project;

    expect(project.name).toBe('Website redesign');
    expect(project.description).toBe('Q1 launch');
    expect(project.status).toBe('ACTIVE');
    expect(project.archivedAt).toBeNull();
    expect(Number.isNaN(Date.parse(project.createdAt))).toBe(false);

    const stored = await prisma.project.findUnique({ where: { id: project.id } });

    expect(stored?.workspaceId).toBe(workspaceId);
  });

  it('lets an ADMIN create a project', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, admin.id, 'ADMIN');

    const response = await adminAgent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Admin project' });

    expect(response.status).toBe(201);
  });

  it('refuses a MEMBER with 403 and writes nothing', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');

    const response = await memberAgent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Nope' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');
    expect(await prisma.project.count()).toBe(0);
  });

  it('returns 404 WORKSPACE_NOT_FOUND to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    const response = await outsiderAgent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Nope' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('rejects a one-character name with 400 and writes nothing', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'x' });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    expect(await prisma.project.count()).toBe(0);
  });

  it('rejects an 81-character name and a 501-character description', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const longName = await agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'a'.repeat(81) });
    const longDescription = await agent
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Valid name', description: 'a'.repeat(501) });

    expect(longName.status).toBe(400);
    expect(longDescription.status).toBe(400);
    expect(await prisma.project.count()).toBe(0);
  });

  it('returns 401 without a session and writes nothing', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await request(app)
      .post(`/api/workspaces/${workspaceId}/projects`)
      .send({ name: 'Anonymous' });

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
    expect(await prisma.project.count()).toBe(0);
  });

  it('returns 400 for a malformed workspace id', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);

    const response = await agent.post('/api/workspaces/not-a-uuid/projects').send({ name: 'Nope' });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('GET /api/workspaces/:workspaceId/projects', () => {
  it('lists active projects by default, newest first', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    await createProjectAs(agent, workspaceId, { name: 'First' });
    await createProjectAs(agent, workspaceId, { name: 'Second' });

    const response = await agent.get(`/api/workspaces/${workspaceId}/projects`);

    expect(response.status).toBe(200);

    const projects = (response.body as ProjectListResponse).data.projects;

    expect(projects.map((project) => project.name)).toEqual(['Second', 'First']);
    expect(projects.every((project) => project.status === 'ACTIVE')).toBe(true);
  });

  it('filters archived projects and supports all', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const active = await createProjectAs(agent, workspaceId, { name: 'Active' });
    const archived = await createProjectAs(agent, workspaceId, { name: 'Archived' });

    await agent.post(`/api/workspaces/${workspaceId}/projects/${archived.id}/archive`);

    const archivedList = await agent.get(`/api/workspaces/${workspaceId}/projects?status=archived`);
    const allList = await agent.get(`/api/workspaces/${workspaceId}/projects?status=all`);

    expect((archivedList.body as ProjectListResponse).data.projects.map((p) => p.id)).toEqual([
      archived.id,
    ]);
    expect((allList.body as ProjectListResponse).data.projects).toHaveLength(2);
    expect(active.id).not.toBe(archived.id);
  });

  it('never includes another workspace’s projects', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');

    await createProjectAs(agent, workspaceA, { name: 'A project' });
    await createProjectAs(agent, workspaceB, { name: 'B project' });

    const response = await agent.get(`/api/workspaces/${workspaceA}/projects`);
    const projects = (response.body as ProjectListResponse).data.projects;

    expect(projects).toHaveLength(1);
    expect(projects[0]?.name).toBe('A project');
  });

  it('lets a MEMBER list projects', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    await createProjectAs(ownerAgent, workspaceId, { name: 'Visible' });

    const response = await memberAgent.get(`/api/workspaces/${workspaceId}/projects`);

    expect(response.status).toBe(200);
    expect((response.body as ProjectListResponse).data.projects).toHaveLength(1);
  });

  it('returns 404 to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    const response = await outsiderAgent.get(`/api/workspaces/${workspaceId}/projects`);

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('rejects an unknown status filter with 400', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await agent.get(`/api/workspaces/${workspaceId}/projects?status=deleted`);

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('GET /api/workspaces/:workspaceId/projects/:projectId', () => {
  it('returns a project to a MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const created = await createProjectAs(ownerAgent, workspaceId, {
      name: 'Detail',
      description: 'Read me',
    });

    const response = await memberAgent.get(`/api/workspaces/${workspaceId}/projects/${created.id}`);

    expect(response.status).toBe(200);
    expect((response.body as ProjectResponse).data.project.name).toBe('Detail');
  });

  it('returns 404 for a project in another workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');

    const projectInB = await createProjectAs(agent, workspaceB, { name: 'B project' });

    const response = await agent.get(`/api/workspaces/${workspaceA}/projects/${projectInB.id}`);

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('returns 400 for a malformed project id', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const response = await agent.get(`/api/workspaces/${workspaceId}/projects/not-a-uuid`);

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('PATCH /api/workspaces/:workspaceId/projects/:projectId', () => {
  it('lets an ADMIN rename a project and clear its description', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, admin.id, 'ADMIN');
    const project = await createProjectAs(ownerAgent, workspaceId, {
      name: 'Old name',
      description: 'Old description',
    });

    const response = await adminAgent
      .patch(`/api/workspaces/${workspaceId}/projects/${project.id}`)
      .send({ name: 'New name', description: null });

    expect(response.status).toBe(200);

    const updated = (response.body as ProjectResponse).data.project;

    expect(updated.name).toBe('New name');
    expect(updated.description).toBeNull();

    const stored = await prisma.project.findUnique({ where: { id: project.id } });

    expect(stored?.name).toBe('New name');
    expect(stored?.description).toBeNull();
  });

  it('refuses a MEMBER with 403 and leaves the row unchanged', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const project = await createProjectAs(ownerAgent, workspaceId, { name: 'Original' });

    const response = await memberAgent
      .patch(`/api/workspaces/${workspaceId}/projects/${project.id}`)
      .send({ name: 'Hijacked' });

    expect(response.status).toBe(403);

    const stored = await prisma.project.findUnique({ where: { id: project.id } });

    expect(stored?.name).toBe('Original');
  });

  it('rejects an empty body with 400', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const project = await createProjectAs(agent, workspaceId, { name: 'Original' });

    const response = await agent
      .patch(`/api/workspaces/${workspaceId}/projects/${project.id}`)
      .send({});

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });

  it('returns 404 when the project belongs to another workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');
    const projectInB = await createProjectAs(agent, workspaceB, { name: 'B project' });

    const response = await agent
      .patch(`/api/workspaces/${workspaceA}/projects/${projectInB.id}`)
      .send({ name: 'Cross-workspace write' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('PROJECT_NOT_FOUND');

    const stored = await prisma.project.findUnique({ where: { id: projectInB.id } });

    expect(stored?.name).toBe('B project');
  });
});

describe('archive and restore', () => {
  it('archives and restores a project, moving it between filters', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const project = await createProjectAs(agent, workspaceId, { name: 'Lifecycle' });

    const archived = await agent.post(
      `/api/workspaces/${workspaceId}/projects/${project.id}/archive`,
    );

    expect(archived.status).toBe(200);

    const archivedBody = (archived.body as ProjectResponse).data.project;

    expect(archivedBody.status).toBe('ARCHIVED');
    expect(archivedBody.archivedAt).not.toBeNull();

    const activeList = await agent.get(`/api/workspaces/${workspaceId}/projects`);
    const archivedList = await agent.get(`/api/workspaces/${workspaceId}/projects?status=archived`);

    expect((activeList.body as ProjectListResponse).data.projects).toHaveLength(0);
    expect((archivedList.body as ProjectListResponse).data.projects).toHaveLength(1);

    const restored = await agent.post(
      `/api/workspaces/${workspaceId}/projects/${project.id}/restore`,
    );

    expect(restored.status).toBe(200);

    const restoredBody = (restored.body as ProjectResponse).data.project;

    expect(restoredBody.status).toBe('ACTIVE');
    expect(restoredBody.archivedAt).toBeNull();
  });

  it('keeps the original archivedAt when archiving twice', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');
    const project = await createProjectAs(agent, workspaceId, { name: 'Twice' });

    const first = await agent.post(`/api/workspaces/${workspaceId}/projects/${project.id}/archive`);
    const second = await agent.post(
      `/api/workspaces/${workspaceId}/projects/${project.id}/archive`,
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((second.body as ProjectResponse).data.project.archivedAt).toBe(
      (first.body as ProjectResponse).data.project.archivedAt,
    );
  });

  it('refuses a MEMBER archiving or restoring with 403', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);
    const workspaceId = await createWorkspaceAs(ownerAgent, 'Acme');

    await seedMembership(workspaceId, member.id, 'MEMBER');
    const project = await createProjectAs(ownerAgent, workspaceId, { name: 'Guarded' });

    const archive = await memberAgent.post(
      `/api/workspaces/${workspaceId}/projects/${project.id}/archive`,
    );

    expect(archive.status).toBe(403);

    await ownerAgent.post(`/api/workspaces/${workspaceId}/projects/${project.id}/archive`);

    const restore = await memberAgent.post(
      `/api/workspaces/${workspaceId}/projects/${project.id}/restore`,
    );

    expect(restore.status).toBe(403);

    const stored = await prisma.project.findUnique({ where: { id: project.id } });

    expect(stored?.status).toBe('ARCHIVED');
  });

  it('returns 404 for archive and restore on another workspace’s project', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');
    const projectInB = await createProjectAs(agent, workspaceB, { name: 'B project' });

    const archive = await agent.post(
      `/api/workspaces/${workspaceA}/projects/${projectInB.id}/archive`,
    );
    const restore = await agent.post(
      `/api/workspaces/${workspaceA}/projects/${projectInB.id}/restore`,
    );

    expect(archive.status).toBe(404);
    expect(restore.status).toBe(404);
    expect((archive.body as ErrorBody).error.code).toBe('PROJECT_NOT_FOUND');
    expect((restore.body as ErrorBody).error.code).toBe('PROJECT_NOT_FOUND');
  });
});

describe('GET /api/workspaces/:workspaceId/projects search and pagination', () => {
  function projectsUrl(workspaceId: string, query = ''): string {
    return `/api/workspaces/${workspaceId}/projects${query}`;
  }

  it('pages newest first with a cursor and no duplicates', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    await createProjectAs(agent, workspaceId, { name: 'First' });
    const second = await createProjectAs(agent, workspaceId, { name: 'Second' });
    const third = await createProjectAs(agent, workspaceId, { name: 'Third' });

    const firstPage = await agent.get(projectsUrl(workspaceId, '?limit=2'));
    const firstBody = firstPage.body as ProjectListResponse;

    expect(firstPage.status).toBe(200);
    expect(firstBody.data.projects.map((project) => project.name)).toEqual(['Third', 'Second']);
    expect(firstBody.data.nextCursor).toBe(second.id);

    const secondPage = await agent.get(
      projectsUrl(workspaceId, `?limit=2&cursor=${firstBody.data.nextCursor}`),
    );
    const secondBody = secondPage.body as ProjectListResponse;

    expect(secondBody.data.projects.map((project) => project.name)).toEqual(['First']);
    expect(secondBody.data.nextCursor).toBeNull();
    expect(third.name).toBe('Third');
  });

  it('searches name and description case-insensitively', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    await createProjectAs(agent, workspaceId, { name: 'Alpha launch' });
    await createProjectAs(agent, workspaceId, {
      name: 'Beta',
      description: 'Contains a needle',
    });
    await createProjectAs(agent, workspaceId, { name: 'Gamma' });

    const byName = await agent.get(projectsUrl(workspaceId, '?q=ALPHA'));
    const byDescription = await agent.get(projectsUrl(workspaceId, '?q=NEEDLE'));
    const missing = await agent.get(projectsUrl(workspaceId, '?q=absent'));

    expect((byName.body as ProjectListResponse).data.projects.map((p) => p.name)).toEqual([
      'Alpha launch',
    ]);
    expect((byDescription.body as ProjectListResponse).data.projects.map((p) => p.name)).toEqual([
      'Beta',
    ]);
    expect((missing.body as ProjectListResponse).data.projects).toHaveLength(0);
  });

  it('composes search with the status filter', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    await createProjectAs(agent, workspaceId, { name: 'Roadmap current' });
    const old = await createProjectAs(agent, workspaceId, { name: 'Roadmap archive' });

    await agent.post(`/api/workspaces/${workspaceId}/projects/${old.id}/archive`);

    const archived = await agent.get(projectsUrl(workspaceId, '?status=archived&q=roadmap'));

    expect((archived.body as ProjectListResponse).data.projects.map((p) => p.name)).toEqual([
      'Roadmap archive',
    ]);
  });

  it('never searches another workspace', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceA = await createWorkspaceAs(agent, 'Workspace A');
    const workspaceB = await createWorkspaceAs(agent, 'Workspace B');

    await createProjectAs(agent, workspaceA, { name: 'Alpha mine' });
    await createProjectAs(agent, workspaceB, { name: 'Alpha secret' });

    const response = await agent.get(projectsUrl(workspaceA, '?q=alpha'));

    expect((response.body as ProjectListResponse).data.projects.map((p) => p.name)).toEqual([
      'Alpha mine',
    ]);
  });

  it('rejects an invalid q, limit or cursor', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);
    const workspaceId = await createWorkspaceAs(agent, 'Acme');

    const emptyQuery = await agent.get(projectsUrl(workspaceId, '?q='));
    const zeroLimit = await agent.get(projectsUrl(workspaceId, '?limit=0'));
    const overLimit = await agent.get(projectsUrl(workspaceId, '?limit=101'));
    const badLimit = await agent.get(projectsUrl(workspaceId, '?limit=abc'));
    const badCursor = await agent.get(projectsUrl(workspaceId, '?cursor=not-a-uuid'));

    for (const response of [emptyQuery, zeroLimit, overLimit, badLimit, badCursor]) {
      expect(response.status).toBe(400);
      expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    }
  });
});
