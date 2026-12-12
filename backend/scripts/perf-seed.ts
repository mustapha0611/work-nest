import { loadEnv } from '../src/config/env.js';
import { hashPassword } from '../src/lib/password.js';
import { createPrismaClient } from '../src/lib/prisma.js';
import type { TaskPriority, TaskStatus } from '../src/generated/prisma/enums.js';

/**
 * Development-only performance dataset.
 *
 * It owns one workspace (`perf-lab`) and resets that workspace's projects and
 * tasks on every run, so measurements are reproducible. It refuses to run in
 * production, where resetting a workspace would be a destructive surprise.
 *
 * Run with: npm run perf:seed -w backend
 * Then:     npm run perf:load -w backend
 */

const WORKSPACE_SLUG = 'perf-lab';
const WORKSPACE_NAME = 'Performance Lab';
const OWNER_EMAIL = 'perf-owner@worknest.local';
const OWNER_PASSWORD = 'worknest-perf-owner';
const MEMBER_EMAIL = 'perf-member@worknest.local';
const TEAMMATE_EMAIL = 'perf-teammate@worknest.local';
const IDLE_PASSWORD = 'worknest-perf-idle';

const ACTIVE_PROJECTS = 10;
const ARCHIVED_PROJECTS = 1;
/** 100 live tasks plus 4 soft-deleted rows per active project. */
const TASKS_PER_ACTIVE_PROJECT = 104;
const SOFT_DELETED_PER_PROJECT = 4;
const TASKS_PER_ARCHIVED_PROJECT = 24;

const STATUSES: readonly TaskStatus[] = ['TODO', 'IN_PROGRESS', 'DONE'];
const PRIORITIES: readonly TaskPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const DAY_MS = 86_400_000;

function assertNotProduction(nodeEnv: string | undefined): void {
  if (nodeEnv === 'production') {
    throw new Error(
      'Refusing to run: the performance seed resets its own workspace and is for development only.',
    );
  }
}

async function main(): Promise<void> {
  // Checked before `loadEnv` so a production run gets this message rather than
  // an unrelated complaint about the production URL contract.
  assertNotProduction(process.env.NODE_ENV);

  const env = loadEnv();
  assertNotProduction(env.NODE_ENV);

  const prisma = createPrismaClient(env.DATABASE_URL);

  try {
    const [ownerHash, idleHash] = await Promise.all([
      hashPassword(OWNER_PASSWORD),
      hashPassword(IDLE_PASSWORD),
    ]);

    const owner = await prisma.user.upsert({
      where: { email: OWNER_EMAIL },
      update: { passwordHash: ownerHash, displayName: 'Perf Owner', deactivatedAt: null },
      create: { email: OWNER_EMAIL, passwordHash: ownerHash, displayName: 'Perf Owner' },
    });

    const member = await prisma.user.upsert({
      where: { email: MEMBER_EMAIL },
      update: { passwordHash: idleHash, displayName: 'Perf Member', deactivatedAt: null },
      create: { email: MEMBER_EMAIL, passwordHash: idleHash, displayName: 'Perf Member' },
    });

    const teammate = await prisma.user.upsert({
      where: { email: TEAMMATE_EMAIL },
      update: { passwordHash: idleHash, displayName: 'Perf Teammate', deactivatedAt: null },
      create: { email: TEAMMATE_EMAIL, passwordHash: idleHash, displayName: 'Perf Teammate' },
    });

    const workspace = await prisma.workspace.upsert({
      where: { slug: WORKSPACE_SLUG },
      update: { name: WORKSPACE_NAME },
      create: { name: WORKSPACE_NAME, slug: WORKSPACE_SLUG },
    });

    for (const [userId, role] of [
      [owner.id, 'OWNER'],
      [member.id, 'MEMBER'],
      [teammate.id, 'MEMBER'],
    ] as const) {
      await prisma.membership.upsert({
        where: { workspaceId_userId: { workspaceId: workspace.id, userId } },
        update: { role },
        create: { workspaceId: workspace.id, userId, role },
      });
    }

    // Reset only this workspace. Deleting projects cascades their tasks; users,
    // memberships and the workspace id stay stable between runs.
    await prisma.project.deleteMany({ where: { workspaceId: workspace.id } });

    const activeProjects: string[] = [];
    const baseDate = Date.UTC(2026, 0, 1);

    for (let projectIndex = 1; projectIndex <= ACTIVE_PROJECTS; projectIndex += 1) {
      const project = await prisma.project.create({
        data: {
          workspaceId: workspace.id,
          name: `Perf project ${String(projectIndex).padStart(2, '0')}`,
          description: `Synthetic project ${projectIndex} for load-test measurements.`,
        },
      });

      activeProjects.push(project.id);

      const rows = Array.from({ length: TASKS_PER_ACTIVE_PROJECT }, (_, taskIndex) => {
        const isDeleted = taskIndex >= TASKS_PER_ACTIVE_PROJECT - SOFT_DELETED_PER_PROJECT;

        return {
          projectId: project.id,
          title: `P${String(projectIndex).padStart(2, '0')} task ${String(taskIndex + 1).padStart(4, '0')}`,
          description:
            taskIndex % 5 === 0
              ? null
              : `Synthetic task ${taskIndex + 1} used to measure list and dashboard queries.`,
          status: STATUSES[taskIndex % STATUSES.length] ?? 'TODO',
          priority: PRIORITIES[(taskIndex * 3) % PRIORITIES.length] ?? 'MEDIUM',
          dueDate: new Date(baseDate + ((taskIndex * 3) % 60) * DAY_MS),
          // Every third task is unassigned so the `me`/`unassigned` filters have data.
          assigneeId: taskIndex % 3 === 0 ? null : taskIndex % 2 === 0 ? member.id : owner.id,
          createdById: owner.id,
          ...(isDeleted ? { deletedAt: new Date(baseDate + taskIndex * DAY_MS) } : {}),
        };
      });

      await prisma.task.createMany({ data: rows });
    }

    for (let archivedIndex = 1; archivedIndex <= ARCHIVED_PROJECTS; archivedIndex += 1) {
      const project = await prisma.project.create({
        data: {
          workspaceId: workspace.id,
          name: `Perf archive ${String(archivedIndex).padStart(2, '0')}`,
          description: 'Archived project kept out of live counts.',
          status: 'ARCHIVED',
          archivedAt: new Date(baseDate),
        },
      });

      const rows = Array.from({ length: TASKS_PER_ARCHIVED_PROJECT }, (_, taskIndex) => ({
        projectId: project.id,
        title: `Archived task ${String(taskIndex + 1).padStart(4, '0')}`,
        status: STATUSES[taskIndex % STATUSES.length] ?? 'TODO',
        priority: PRIORITIES[taskIndex % PRIORITIES.length] ?? 'MEDIUM',
        dueDate: new Date(baseDate + (taskIndex % 30) * DAY_MS),
        assigneeId: taskIndex % 2 === 0 ? member.id : null,
        createdById: owner.id,
        ...(taskIndex >= TASKS_PER_ARCHIVED_PROJECT - SOFT_DELETED_PER_PROJECT
          ? { deletedAt: new Date(baseDate + taskIndex * DAY_MS) }
          : {}),
      }));

      await prisma.task.createMany({ data: rows });
    }

    const [projects, tasks] = await Promise.all([
      prisma.project.count({ where: { workspaceId: workspace.id } }),
      prisma.task.count({ where: { project: { workspaceId: workspace.id }, deletedAt: null } }),
    ]);

    console.log('Performance dataset ready.');
    console.log(`  workspace: ${workspace.id} (${WORKSPACE_SLUG})`);
    console.log(`  first project: ${activeProjects[0]}`);
    console.log(
      `  projects: ${projects} (${ACTIVE_PROJECTS} active, ${ARCHIVED_PROJECTS} archived)`,
    );
    console.log(`  live tasks: ${tasks}`);
    console.log(`  sign in: ${OWNER_EMAIL} / ${OWNER_PASSWORD}`);
    console.log('  dataset is reset on every perf:seed run; development only.');
  } finally {
    await prisma.$disconnect();
  }
}

await main();
