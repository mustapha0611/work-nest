import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { loadEnv } from '../../config/env.js';
import { createLogger } from '../../lib/logger.js';
import { hashPassword } from '../../lib/password.js';
import { createPrismaClient, disconnectPrismaClient } from '../../lib/prisma.js';
import { resolveTestDatabaseUrl } from './test-env.js';

/**
 * Integration tests for the M5 workspace API and its tenancy gate.
 *
 * These drive the real Express stack against a real PostgreSQL, because the
 * behaviour that matters — the membership lookup, the 404-for-non-members
 * policy and the create transaction — lives in the seams between middleware,
 * service and database. A unit test with a mocked Prisma would agree with an
 * implementation that forgets the `userId` filter.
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

/** A fresh app per test, like `auth.db.test.ts`, so rate-limit counters do not leak. */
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

function createUser(email: string, deactivatedAt: Date | null = null) {
  return prisma.user.create({
    data: {
      email,
      passwordHash,
      displayName: email.split('@')[0] ?? email,
      deactivatedAt,
    },
  });
}

/**
 * Seeds a membership directly, for actors whose role the create endpoint cannot
 * produce: there is no API yet for adding an `ADMIN` or a second `MEMBER`.
 */
function seedMembership(workspaceId: string, userId: string, role: 'MEMBER' | 'ADMIN' | 'OWNER') {
  return prisma.membership.create({ data: { workspaceId, userId, role } });
}

type Agent = ReturnType<typeof request>;

async function createWorkspaceAs(agent: Agent, name: string): Promise<WorkspaceSummaryBody> {
  const response = await agent.post('/api/workspaces').send({ name });
  expect(response.status).toBe(201);
  return createdWorkspace(response);
}

/**
 * Signs in through the real login endpoint so the agent holds a real session
 * cookie. Tests must not fabricate a session row: the cookie path is part of
 * what is under test.
 */
async function signIn(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);

  const response = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
  expect(response.status).toBe(200);

  return agent;
}

interface WorkspaceSummaryBody {
  id: string;
  name: string;
  slug: string;
  role: string;
  memberCount: number;
  createdAt: string;
}

interface WorkspaceBody {
  data: { workspace: WorkspaceSummaryBody };
}

interface WorkspaceListBody {
  data: { workspaces: WorkspaceSummaryBody[] };
}

interface WorkspaceMemberBody {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  joinedAt: string;
}

interface MemberListBody {
  data: { members: WorkspaceMemberBody[] };
}

interface MemberBody {
  data: { member: WorkspaceMemberBody };
}

interface ErrorBody {
  error: { code: string; message: string };
}

function createdWorkspace(response: { body: unknown }): WorkspaceSummaryBody {
  return (response.body as WorkspaceBody).data.workspace;
}

beforeAll(async () => {
  // One hash for the whole file: argon2 is deliberately slow, and every test
  // shares the same password.
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(resetDatabase);

afterAll(async () => {
  await prisma.$disconnect();
  await disconnectPrismaClient();
});

describe('POST /api/workspaces', () => {
  it('creates the workspace and the caller’s OWNER membership in one transaction', async () => {
    const user = await createUser('owner@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, user.email);

    const response = await agent.post('/api/workspaces').send({ name: '  Acme Corp  ' });

    expect(response.status).toBe(201);

    const workspace = createdWorkspace(response);

    expect(workspace.name).toBe('Acme Corp');
    expect(workspace.slug).toBe('acme-corp');
    expect(workspace.role).toBe('OWNER');
    expect(workspace.memberCount).toBe(1);
    expect(workspace.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(Number.isNaN(Date.parse(workspace.createdAt))).toBe(false);

    // The endpoint may never leak the account row it was built from.
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');

    const memberships = await prisma.membership.findMany({
      where: { workspaceId: workspace.id },
    });

    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.userId).toBe(user.id);
    expect(memberships[0]?.role).toBe('OWNER');
    expect(await prisma.workspace.count()).toBe(1);
  });

  it('rejects a one-character name with 400 and writes nothing', async () => {
    const user = await createUser('short@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, user.email);

    const response = await agent.post('/api/workspaces').send({ name: 'x' });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    expect(await prisma.workspace.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
  });

  it('rejects an 81-character name with 400 and writes nothing', async () => {
    const user = await createUser('long@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, user.email);

    const response = await agent.post('/api/workspaces').send({ name: 'a'.repeat(81) });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    expect(await prisma.workspace.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
  });

  it('returns 401 without a session cookie and writes nothing', async () => {
    const app = buildApp();

    const response = await request(app).post('/api/workspaces').send({ name: 'Anonymous Co' });

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
    expect(await prisma.workspace.count()).toBe(0);
    expect(await prisma.membership.count()).toBe(0);
  });

  it('gives two workspaces with the same name different slugs', async () => {
    const user = await createUser('same-name@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, user.email);

    const first = await agent.post('/api/workspaces').send({ name: 'Acme' });
    const second = await agent.post('/api/workspaces').send({ name: 'Acme' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const firstSlug = createdWorkspace(first).slug;
    const secondSlug = createdWorkspace(second).slug;

    expect(firstSlug).toBe('acme');
    expect(secondSlug).not.toBe(firstSlug);
    // Six lowercase hex characters, appended after a hyphen.
    expect(secondSlug).toMatch(/^acme-[0-9a-f]{6}$/);
    expect(await prisma.workspace.count()).toBe(2);
  });
});

describe('GET /api/workspaces', () => {
  it('returns only the caller’s workspaces, newest first, with role and memberCount', async () => {
    const alice = await createUser('alice@worknest.test');
    const bob = await createUser('bob@worknest.test');
    const app = buildApp();
    const aliceAgent = await signIn(app, alice.email);
    const bobAgent = await signIn(app, bob.email);

    const alpha = createdWorkspace(
      await aliceAgent.post('/api/workspaces').send({ name: 'Alpha' }),
    );
    const beta = createdWorkspace(await aliceAgent.post('/api/workspaces').send({ name: 'Beta' }));
    const gamma = createdWorkspace(await bobAgent.post('/api/workspaces').send({ name: 'Gamma' }));

    // Pin creation times so "newest first" does not depend on two transactions
    // landing in different milliseconds.
    await prisma.workspace.update({
      where: { id: alpha.id },
      data: { createdAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    await prisma.workspace.update({
      where: { id: beta.id },
      data: { createdAt: new Date('2026-01-02T00:00:00.000Z') },
    });

    const response = await aliceAgent.get('/api/workspaces');

    expect(response.status).toBe(200);

    const body = response.body as WorkspaceListBody;
    const workspaces = body.data.workspaces;

    expect(workspaces.map((workspace) => workspace.id)).toEqual([beta.id, alpha.id]);

    for (const workspace of workspaces) {
      expect(workspace.role).toBe('OWNER');
      expect(workspace.memberCount).toBe(1);
      expect(workspace.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }

    expect(workspaces.some((workspace) => workspace.id === gamma.id)).toBe(false);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('returns 401 without a session cookie', async () => {
    const app = buildApp();

    const response = await request(app).get('/api/workspaces');

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
  });
});

describe('GET /api/workspaces/:workspaceId', () => {
  it('returns the workspace to a member with their role', async () => {
    const owner = await createUser('detail@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, owner.email);

    const created = createdWorkspace(
      await agent.post('/api/workspaces').send({ name: 'Detail Co' }),
    );

    const response = await agent.get(`/api/workspaces/${created.id}`);

    expect(response.status).toBe(200);
    expect((response.body as WorkspaceBody).data.workspace).toMatchObject({
      id: created.id,
      name: 'Detail Co',
      role: 'OWNER',
      memberCount: 1,
    });
  });

  it('answers 404, not 403, for a signed-in non-member', async () => {
    const owner = await createUser('private@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);

    const workspace = createdWorkspace(
      await ownerAgent.post('/api/workspaces').send({ name: 'Private Co' }),
    );

    const response = await outsiderAgent.get(`/api/workspaces/${workspace.id}`);

    // A 403 would confirm the workspace exists. Non-members must not be able to
    // distinguish a hidden workspace from an unknown id.
    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
    expect(await prisma.workspace.count()).toBe(1);
  });

  it('returns 401 without a session cookie', async () => {
    const owner = await createUser('anon-target@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = createdWorkspace(
      await ownerAgent.post('/api/workspaces').send({ name: 'Anon Target' }),
    );

    const response = await request(app).get(`/api/workspaces/${workspace.id}`);

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a malformed workspace id with 400', async () => {
    const user = await createUser('bad-id@worknest.test');
    const app = buildApp();
    const agent = await signIn(app, user.email);

    const response = await agent.get('/api/workspaces/not-a-uuid');

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('GET /api/workspaces/:workspaceId/members', () => {
  it('lets a MEMBER read the workspace and list every member, owner first', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Roster Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const detail = await memberAgent.get(`/api/workspaces/${workspace.id}`);

    expect(detail.status).toBe(200);
    expect((detail.body as WorkspaceBody).data.workspace).toMatchObject({
      id: workspace.id,
      role: 'MEMBER',
      memberCount: 2,
    });

    const response = await memberAgent.get(`/api/workspaces/${workspace.id}/members`);

    expect(response.status).toBe(200);

    const members = (response.body as MemberListBody).data.members;

    // Role rank first (OWNER, ADMIN, MEMBER), then join date ascending.
    expect(members.map((entry) => entry.email)).toEqual([owner.email, member.email]);
    expect(members.map((entry) => entry.role)).toEqual(['OWNER', 'MEMBER']);

    for (const entry of members) {
      expect(Number.isNaN(Date.parse(entry.joinedAt))).toBe(false);
      expect(Object.keys(entry).sort()).toEqual([
        'displayName',
        'email',
        'joinedAt',
        'role',
        'userId',
      ]);
    }

    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('orders by role rank, then by join date ascending', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const newerMember = await createUser('newer-member@worknest.test');
    const olderMember = await createUser('older-member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Ordering Co');
    const adminMembership = await seedMembership(workspace.id, admin.id, 'ADMIN');
    const newerMembership = await seedMembership(workspace.id, newerMember.id, 'MEMBER');
    // Inserted last, but pinned to the earlier date: the sort must use join
    // date, not insertion order.
    const olderMembership = await seedMembership(workspace.id, olderMember.id, 'MEMBER');

    // Join dates deliberately disagree with rank: the admin joined last but
    // must still sort second, so rank is the primary key and join date only
    // breaks ties within a role.
    await prisma.membership.update({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: owner.id } },
      data: { createdAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    await prisma.membership.update({
      where: { id: olderMembership.id },
      data: { createdAt: new Date('2026-01-02T00:00:00.000Z') },
    });
    await prisma.membership.update({
      where: { id: newerMembership.id },
      data: { createdAt: new Date('2026-01-03T00:00:00.000Z') },
    });
    await prisma.membership.update({
      where: { id: adminMembership.id },
      data: { createdAt: new Date('2026-01-04T00:00:00.000Z') },
    });

    const response = await ownerAgent.get(`/api/workspaces/${workspace.id}/members`);

    expect(response.status).toBe(200);
    expect((response.body as MemberListBody).data.members.map((member) => member.email)).toEqual([
      owner.email,
      admin.email,
      olderMember.email,
      newerMember.email,
    ]);
  });

  it('answers 404, not 403, to a signed-in non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Private Roster');
    const response = await outsiderAgent.get(`/api/workspaces/${workspace.id}/members`);

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('returns 401 without a session cookie', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Anon Roster');
    const response = await request(app).get(`/api/workspaces/${workspace.id}/members`);

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/workspaces/:workspaceId/members', () => {
  it('lets an ADMIN add a MEMBER and normalises the email', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const target = await createUser('target@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Add Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const response = await adminAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: '  Target@WorkNest.Test  ', role: 'MEMBER' });

    expect(response.status).toBe(201);

    const member = (response.body as MemberBody).data.member;

    expect(member).toMatchObject({
      userId: target.id,
      email: 'target@worknest.test',
      displayName: 'target',
      role: 'MEMBER',
    });
    expect(typeof member.joinedAt).toBe('string');
    expect(Number.isNaN(Date.parse(member.joinedAt))).toBe(false);

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: target.id } },
    });

    expect(stored?.role).toBe('MEMBER');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('defaults an omitted role to MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const target = await createUser('defaulted@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Default Role Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const response = await adminAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: target.email });

    expect(response.status).toBe(201);
    expect((response.body as MemberBody).data.member.role).toBe('MEMBER');
  });

  it('refuses an ADMIN adding an ADMIN or an OWNER', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const newAdmin = await createUser('new-admin@worknest.test');
    const newOwner = await createUser('new-owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Grant Ceiling Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const addAdmin = await adminAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: newAdmin.email, role: 'ADMIN' });

    expect(addAdmin.status).toBe(403);
    expect((addAdmin.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const addOwner = await adminAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: newOwner.email, role: 'OWNER' });

    expect(addOwner.status).toBe(403);
    expect((addOwner.body as ErrorBody).error.code).toBe('FORBIDDEN');
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(2);
  });

  it('checks the grant rule before looking the email up', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Grant First Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    // The email does not exist, but the admin may not grant ADMIN, so the
    // answer must be 403 rather than 404: the forbidden grant is refused first.
    const response = await adminAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: 'nobody@worknest.test', role: 'ADMIN' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');
  });

  it('lets an OWNER add an ADMIN and another OWNER', async () => {
    const owner = await createUser('owner@worknest.test');
    const newAdmin = await createUser('new-admin@worknest.test');
    const newOwner = await createUser('new-owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Owner Grants Co');

    const addAdmin = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: newAdmin.email, role: 'ADMIN' });

    expect(addAdmin.status).toBe(201);
    expect((addAdmin.body as MemberBody).data.member.role).toBe('ADMIN');

    const addOwner = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: newOwner.email, role: 'OWNER' });

    expect(addOwner.status).toBe(201);
    expect((addOwner.body as MemberBody).data.member.role).toBe('OWNER');
  });

  it('refuses a MEMBER at the ADMIN gate', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const target = await createUser('target@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Gate Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await memberAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: target.email, role: 'MEMBER' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(2);
  });

  it('answers 409 ALREADY_MEMBER for a duplicate', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Duplicate Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: member.email });

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('ALREADY_MEMBER');
  });

  it('answers 404 USER_NOT_FOUND for an unknown email', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Unknown Account Co');

    const response = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: 'nobody@worknest.test' });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('USER_NOT_FOUND');
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(1);
  });

  it('answers 404 USER_NOT_FOUND for a deactivated account', async () => {
    const owner = await createUser('owner@worknest.test');
    const deactivated = await createUser(
      'deactivated@worknest.test',
      new Date('2026-01-01T00:00:00.000Z'),
    );
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Deactivated Co');

    const response = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: deactivated.email });

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('USER_NOT_FOUND');
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(1);
  });

  it('rejects a malformed email with 400 and writes nothing', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Bad Email Co');

    const response = await ownerAgent
      .post(`/api/workspaces/${workspace.id}/members`)
      .send({ email: 'not-an-email' });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
    expect(await prisma.membership.count({ where: { workspaceId: workspace.id } })).toBe(1);
  });
});

describe('PATCH /api/workspaces/:workspaceId/members/:userId', () => {
  it('lets an OWNER promote a MEMBER to ADMIN', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Promotion Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/${member.id}`)
      .send({ role: 'ADMIN' });

    expect(response.status).toBe(200);
    expect((response.body as MemberBody).data.member.role).toBe('ADMIN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: member.id } },
    });

    expect(stored?.role).toBe('ADMIN');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('lets an OWNER promote a MEMBER straight to OWNER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Co-owner Grant Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/${member.id}`)
      .send({ role: 'OWNER' });

    expect(response.status).toBe(200);
    expect((response.body as MemberBody).data.member.role).toBe('OWNER');
  });

  it('refuses an ADMIN promoting a MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Admin Promotion Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await adminAgent
      .patch(`/api/workspaces/${workspace.id}/members/${member.id}`)
      .send({ role: 'ADMIN' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: member.id } },
    });

    expect(stored?.role).toBe('MEMBER');
  });

  it('refuses a MEMBER promoting a peer MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const peer = await createUser('peer@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Member Promotion Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');
    await seedMembership(workspace.id, peer.id, 'MEMBER');

    const response = await memberAgent
      .patch(`/api/workspaces/${workspace.id}/members/${peer.id}`)
      .send({ role: 'ADMIN' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: peer.id } },
    });

    expect(stored?.role).toBe('MEMBER');
  });

  it('refuses an ADMIN changing another ADMIN', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const peer = await createUser('peer@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Peer Admin Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');
    await seedMembership(workspace.id, peer.id, 'ADMIN');

    const response = await adminAgent
      .patch(`/api/workspaces/${workspace.id}/members/${peer.id}`)
      .send({ role: 'MEMBER' });

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');
  });

  it('refuses every self role change, promotion or demotion', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Self Change Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const selfPromotion = await memberAgent
      .patch(`/api/workspaces/${workspace.id}/members/${member.id}`)
      .send({ role: 'ADMIN' });

    expect(selfPromotion.status).toBe(403);
    expect((selfPromotion.body as ErrorBody).error.code).toBe('FORBIDDEN');
    expect((selfPromotion.body as ErrorBody).error.message).toBe(
      'You cannot change your own role.',
    );

    const selfDemotion = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/${owner.id}`)
      .send({ role: 'MEMBER' });

    expect(selfDemotion.status).toBe(403);
    expect((selfDemotion.body as ErrorBody).error.code).toBe('FORBIDDEN');
    expect((selfDemotion.body as ErrorBody).error.message).toBe('You cannot change your own role.');

    const ownerMembership = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: owner.id } },
    });

    expect(ownerMembership?.role).toBe('OWNER');
  });

  it('rejects a malformed userId with 400', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Bad Member Id Co');

    const response = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/not-a-uuid`)
      .send({ role: 'ADMIN' });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });

  it('lets an OWNER demote an ADMIN to MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Demotion Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const response = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/${admin.id}`)
      .send({ role: 'MEMBER' });

    expect(response.status).toBe(200);
    expect((response.body as MemberBody).data.member.role).toBe('MEMBER');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: admin.id } },
    });

    expect(stored?.role).toBe('MEMBER');
  });

  it('treats a same-role change as an idempotent 200', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Idempotent Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await ownerAgent
      .patch(`/api/workspaces/${workspace.id}/members/${member.id}`)
      .send({ role: 'MEMBER' });

    expect(response.status).toBe(200);
    expect((response.body as MemberBody).data.member.role).toBe('MEMBER');
  });
});

describe('DELETE /api/workspaces/:workspaceId/members/:userId', () => {
  it('lets an ADMIN remove a MEMBER and takes away their access', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Removal Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await adminAgent.delete(
      `/api/workspaces/${workspace.id}/members/${member.id}`,
    );

    expect(response.status).toBe(204);
    expect(response.text).toBe('');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: member.id } },
    });

    expect(stored).toBeNull();

    const detail = await memberAgent.get(`/api/workspaces/${workspace.id}`);

    expect(detail.status).toBe(404);
    expect((detail.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('refuses a MEMBER removing another MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const peer = await createUser('peer@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Member Removal Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');
    await seedMembership(workspace.id, peer.id, 'MEMBER');

    const response = await memberAgent.delete(`/api/workspaces/${workspace.id}/members/${peer.id}`);

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: peer.id } },
    });

    expect(stored?.role).toBe('MEMBER');
  });

  it('refuses an ADMIN removing another ADMIN', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const peer = await createUser('peer@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Peer Removal Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');
    await seedMembership(workspace.id, peer.id, 'ADMIN');

    const response = await adminAgent.delete(`/api/workspaces/${workspace.id}/members/${peer.id}`);

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: peer.id } },
    });

    expect(stored?.role).toBe('ADMIN');
  });

  it('lets an OWNER remove a MEMBER', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Owner Member Removal Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await ownerAgent.delete(
      `/api/workspaces/${workspace.id}/members/${member.id}`,
    );

    expect(response.status).toBe(204);
    expect(
      await prisma.membership.count({ where: { workspaceId: workspace.id, userId: member.id } }),
    ).toBe(0);
  });

  it('lets an OWNER remove an ADMIN', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Owner Removal Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const response = await ownerAgent.delete(`/api/workspaces/${workspace.id}/members/${admin.id}`);

    expect(response.status).toBe(204);
    expect(
      await prisma.membership.count({ where: { workspaceId: workspace.id, userId: admin.id } }),
    ).toBe(0);
  });

  it('answers 404 MEMBER_NOT_FOUND for a user who is not a member', async () => {
    const owner = await createUser('owner@worknest.test');
    const stranger = await createUser('stranger@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Stranger Co');

    const response = await ownerAgent.delete(
      `/api/workspaces/${workspace.id}/members/${stranger.id}`,
    );

    expect(response.status).toBe(404);
    expect((response.body as ErrorBody).error.code).toBe('MEMBER_NOT_FOUND');
  });

  it('refuses the last owner leaving', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Last Owner Co');

    const response = await ownerAgent.delete(`/api/workspaces/${workspace.id}/members/${owner.id}`);

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('LAST_OWNER');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: owner.id } },
    });

    expect(stored?.role).toBe('OWNER');
  });

  it('lets a MEMBER leave and then denies workspace access', async () => {
    const owner = await createUser('owner@worknest.test');
    const member = await createUser('member@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const memberAgent = await signIn(app, member.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Leave Co');
    await seedMembership(workspace.id, member.id, 'MEMBER');

    const response = await memberAgent.delete(
      `/api/workspaces/${workspace.id}/members/${member.id}`,
    );

    expect(response.status).toBe(204);

    const detail = await memberAgent.get(`/api/workspaces/${workspace.id}`);

    expect(detail.status).toBe(404);
    expect((detail.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('lets an ADMIN leave and then denies workspace access', async () => {
    const owner = await createUser('owner@worknest.test');
    const admin = await createUser('admin@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const adminAgent = await signIn(app, admin.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Admin Leave Co');
    await seedMembership(workspace.id, admin.id, 'ADMIN');

    const response = await adminAgent.delete(`/api/workspaces/${workspace.id}/members/${admin.id}`);

    expect(response.status).toBe(204);

    const detail = await adminAgent.get(`/api/workspaces/${workspace.id}`);

    expect(detail.status).toBe(404);
    expect((detail.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
  });

  it('refuses an OWNER removing a peer OWNER', async () => {
    const owner = await createUser('owner@worknest.test');
    const coOwner = await createUser('co-owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Peer Owners Co');
    await seedMembership(workspace.id, coOwner.id, 'OWNER');

    const response = await ownerAgent.delete(
      `/api/workspaces/${workspace.id}/members/${coOwner.id}`,
    );

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');

    const stored = await prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: coOwner.id } },
    });

    expect(stored?.role).toBe('OWNER');
  });

  it('lets one of two owners leave, then refuses the remaining owner', async () => {
    const owner = await createUser('owner@worknest.test');
    const coOwner = await createUser('co-owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const coOwnerAgent = await signIn(app, coOwner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Two Owners Co');
    await seedMembership(workspace.id, coOwner.id, 'OWNER');

    const firstLeave = await ownerAgent.delete(
      `/api/workspaces/${workspace.id}/members/${owner.id}`,
    );

    expect(firstLeave.status).toBe(204);

    const lastLeave = await coOwnerAgent.delete(
      `/api/workspaces/${workspace.id}/members/${coOwner.id}`,
    );

    expect(lastLeave.status).toBe(409);
    expect((lastLeave.body as ErrorBody).error.code).toBe('LAST_OWNER');
  });

  it('rejects a malformed userId with 400', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Bad Removal Id Co');

    const response = await ownerAgent.delete(`/api/workspaces/${workspace.id}/members/not-a-uuid`);

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_REQUEST');
  });
});

describe('membership authorization boundaries', () => {
  it('answers 404 WORKSPACE_NOT_FOUND on every member endpoint to a non-member', async () => {
    const owner = await createUser('owner@worknest.test');
    const outsider = await createUser('outsider@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);
    const outsiderAgent = await signIn(app, outsider.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Boundary Co');

    const responses = [
      await outsiderAgent.get(`/api/workspaces/${workspace.id}/members`),
      await outsiderAgent
        .post(`/api/workspaces/${workspace.id}/members`)
        .send({ email: outsider.email }),
      await outsiderAgent
        .patch(`/api/workspaces/${workspace.id}/members/${outsider.id}`)
        .send({ role: 'MEMBER' }),
      await outsiderAgent.delete(`/api/workspaces/${workspace.id}/members/${outsider.id}`),
    ];

    for (const response of responses) {
      expect(response.status).toBe(404);
      expect((response.body as ErrorBody).error.code).toBe('WORKSPACE_NOT_FOUND');
    }
  });

  it('returns 401 on every member endpoint without a session cookie', async () => {
    const owner = await createUser('owner@worknest.test');
    const app = buildApp();
    const ownerAgent = await signIn(app, owner.email);

    const workspace = await createWorkspaceAs(ownerAgent, 'Anonymous Boundary Co');

    const responses = [
      await request(app).get(`/api/workspaces/${workspace.id}/members`),
      await request(app)
        .post(`/api/workspaces/${workspace.id}/members`)
        .send({ email: 'someone@worknest.test' }),
      await request(app)
        .patch(`/api/workspaces/${workspace.id}/members/${owner.id}`)
        .send({ role: 'MEMBER' }),
      await request(app).delete(`/api/workspaces/${workspace.id}/members/${owner.id}`),
    ];

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
    }
  });
});
