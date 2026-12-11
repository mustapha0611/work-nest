import { randomBytes } from 'node:crypto';

import { Prisma } from '../../generated/prisma/client.js';
import type { Role } from '../../generated/prisma/enums.js';
import { HttpError } from '../../lib/http-error.js';
import { getPrismaClient } from '../../lib/prisma.js';
import { canGrantRole, canManageMember } from './roles.js';
import { slugCandidate, slugify } from './slug.js';
import {
  toDashboardRecentTask,
  toWorkspaceMember,
  toWorkspaceSummary,
  type DashboardProjectCounts,
  type DashboardTaskCounts,
  type WorkspaceDashboard,
  type WorkspaceMember,
  type WorkspaceSummary,
} from './workspaces.types.js';

const MAX_SLUG_ATTEMPTS = 5;
const SLUG_SUFFIX_BYTES = 3;
const RECENT_TASK_LIMIT = 5;

/**
 * The shape the member queries return: the membership row plus the three user
 * columns the API publishes. Keeping it explicit means the mapper has no path
 * to a password hash or a relation that was not selected.
 */
interface MembershipWithUser {
  userId: string;
  role: Role;
  createdAt: Date;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
}

function memberFromMembership(membership: MembershipWithUser): WorkspaceMember {
  return toWorkspaceMember({
    userId: membership.userId,
    email: membership.user.email,
    displayName: membership.user.displayName,
    role: membership.role,
    joinedAt: membership.createdAt,
  });
}

/**
 * A Prisma unique-constraint violation (`P2002`).
 *
 * The code is the same whoever lost the race, so each call site states which
 * constraint it expects: the workspace slug on creation, the membership
 * composite key on add.
 */
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * A write targeted a membership that no longer exists.
 *
 * The row can disappear between the lookup that authorized the action and the
 * write that performs it, so a missing record is reported as `404` rather than
 * surfacing as a 500.
 */
function isMissingMembership(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

export async function createWorkspace(userId: string, name: string): Promise<WorkspaceSummary> {
  const base = slugify(name);

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    // The first attempt uses the readable slug. Retries append six random hex
    // characters, which is enough to break a tie without making the URL ugly.
    const slug =
      attempt === 0 ? base : slugCandidate(base, randomBytes(SLUG_SUFFIX_BYTES).toString('hex'));

    try {
      const workspace = await getPrismaClient().$transaction(async (tx) => {
        const created = await tx.workspace.create({ data: { name, slug } });

        // Same transaction: a workspace without its OWNER would be a tenant
        // nobody can administer, so the two writes must succeed or fail
        // together.
        await tx.membership.create({
          data: { workspaceId: created.id, userId, role: 'OWNER' },
        });

        return created;
      });

      return toWorkspaceSummary({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        createdAt: workspace.createdAt,
        role: 'OWNER',
        memberCount: 1,
      });
    } catch (error) {
      // Only the slug can collide here: the workspace id is generated, and its
      // membership row is the first one for a brand-new workspace, so the
      // composite unique key cannot be the failing constraint.
      if (!isUniqueViolation(error)) {
        throw error;
      }
    }
  }

  // Five collisions in a row means the readable base is exhausted under load;
  // reporting a conflict is more honest than silently spending more attempts.
  throw new HttpError(409, 'SLUG_TAKEN', 'That workspace name is already in use. Try another.');
}

/**
 * Lists exactly the workspaces the caller belongs to.
 *
 * The membership table is the tenant boundary, so the filter is `userId` — a
 * workspace the caller is not a member of cannot appear, by construction.
 */
export async function listWorkspacesForUser(userId: string): Promise<WorkspaceSummary[]> {
  const memberships = await getPrismaClient().membership.findMany({
    where: { userId },
    include: {
      workspace: {
        include: { _count: { select: { memberships: true } } },
      },
    },
    orderBy: { workspace: { createdAt: 'desc' } },
  });

  return memberships.map((membership) =>
    toWorkspaceSummary({
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      createdAt: membership.workspace.createdAt,
      role: membership.role,
      memberCount: membership.workspace._count.memberships,
    }),
  );
}

/**
 * Loads one workspace for a caller the access gate has already admitted.
 *
 * `role` comes from `req.membership`, so the membership row is not queried a
 * second time. A null result at this point means the row disappeared between
 * the gate and the handler; it is still rendered as "not found" and leaks
 * nothing.
 */
export async function getWorkspaceForMember(
  workspaceId: string,
  role: Role,
): Promise<WorkspaceSummary> {
  const workspace = await getPrismaClient().workspace.findUnique({
    where: { id: workspaceId },
    include: { _count: { select: { memberships: true } } },
  });

  if (!workspace) {
    throw new HttpError(404, 'WORKSPACE_NOT_FOUND', 'Workspace not found.');
  }

  return toWorkspaceSummary({
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    createdAt: workspace.createdAt,
    role,
    memberCount: workspace._count.memberships,
  });
}

/**
 * Loads the workspace dashboard for a caller the access gate already admitted.
 *
 * Every query uses the gate's `workspaceId`, never a client-supplied one. The
 * four reads run in one transaction so the counts and the recent rows describe
 * the same snapshot; without that, a task created between two queries could be
 * counted but never listed.
 *
 * Archived projects keep their tasks readable through the project routes, but
 * they are history: only active projects contribute live task counts and recent
 * tasks. Soft-deleted tasks are excluded everywhere, matching every task list.
 */
export async function getWorkspaceDashboard(workspaceId: string): Promise<WorkspaceDashboard> {
  const prisma = getPrismaClient();
  const today = startOfTodayUtc();

  // One predicate for every live task query. Archived projects and deleted
  // tasks are excluded before any status or date filter is applied.
  const liveTasks = {
    deletedAt: null,
    project: { workspaceId, status: 'ACTIVE' as const },
  } satisfies Prisma.TaskWhereInput;

  const [activeProjects, archivedProjects, todo, inProgress, done, overdue, recentTasks] =
    await prisma.$transaction([
      prisma.project.count({ where: { workspaceId, status: 'ACTIVE' } }),
      prisma.project.count({ where: { workspaceId, status: 'ARCHIVED' } }),
      prisma.task.count({ where: { ...liveTasks, status: 'TODO' } }),
      prisma.task.count({ where: { ...liveTasks, status: 'IN_PROGRESS' } }),
      prisma.task.count({ where: { ...liveTasks, status: 'DONE' } }),
      prisma.task.count({
        where: { ...liveTasks, status: { not: 'DONE' }, dueDate: { lt: today } },
      }),
      prisma.task.findMany({
        where: liveTasks,
        orderBy: { id: 'desc' },
        take: RECENT_TASK_LIMIT,
        include: {
          project: { select: { name: true } },
          assignee: { select: { id: true, displayName: true } },
        },
      }),
    ]);

  const projectCounts: DashboardProjectCounts = {
    active: activeProjects,
    archived: archivedProjects,
  };
  const taskCounts: DashboardTaskCounts = { todo, inProgress, done, overdue };

  return {
    projectCounts,
    taskCounts,
    recentTasks: recentTasks.map((task) =>
      toDashboardRecentTask({
        id: task.id,
        projectId: task.projectId,
        projectName: task.project.name,
        title: task.title,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
        assignee: task.assignee,
        createdAt: task.createdAt,
      }),
    ),
  };
}

/**
 * Today's UTC midnight, matching how a task's calendar `dueDate` is stored.
 *
 * Comparing against a local midnight would make one task overdue for one member
 * and not another, depending on their timezone.
 */
function startOfTodayUtc(): Date {
  const now = new Date();

  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Lists the members of a workspace the access gate already admitted.
 *
 * The gate proved the caller is a member and supplied the workspace id, so
 * there is no second membership lookup here. The role order comes from the
 * enum's declaration order (`OWNER`, `ADMIN`, `MEMBER`), which is why an
 * ascending sort puts the most powerful roles first.
 */
export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const memberships = await getPrismaClient().membership.findMany({
    where: { workspaceId },
    include: { user: { select: { id: true, email: true, displayName: true } } },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });

  return memberships.map(memberFromMembership);
}

/**
 * Adds an existing, active account to a workspace by email.
 *
 * The grant rule runs before the user lookup: a caller who may not grant the
 * role is refused without the service reading the `User` table, so a forbidden
 * request cannot be used to probe which emails exist. An unknown email and a
 * deactivated account then get the same 404, so the endpoint cannot reveal
 * account state either.
 */
export async function addWorkspaceMember(
  actorRole: Role,
  workspaceId: string,
  email: string,
  role: Role,
): Promise<WorkspaceMember> {
  if (!canGrantRole(actorRole, role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot grant that role.');
  }

  const prisma = getPrismaClient();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || user.deactivatedAt !== null) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'No active account matches that email.');
  }

  const existing = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: user.id } },
  });

  if (existing) {
    throw new HttpError(409, 'ALREADY_MEMBER', 'That account is already a member.');
  }

  try {
    const membership = await prisma.membership.create({
      data: { workspaceId, userId: user.id, role },
      include: { user: { select: { id: true, email: true, displayName: true } } },
    });

    return memberFromMembership(membership);
  } catch (error) {
    // The pre-check above is a friendly early answer, not a guarantee: two adds
    // can both pass it before either insert lands, and only the `(workspaceId,
    // userId)` unique key can arbitrate. Translate its violation to the same 409.
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'ALREADY_MEMBER', 'That account is already a member.');
    }

    throw error;
  }
}

/**
 * Changes one member's role after applying the manage and grant rules.
 *
 * A self-change is always refused: a user who wants a different role must be
 * changed by somebody else, which keeps the action auditable and prevents a
 * sole owner from talking themselves out of ownership.
 */
export async function changeMemberRole(
  actorRole: Role,
  actorUserId: string,
  workspaceId: string,
  targetUserId: string,
  role: Role,
): Promise<WorkspaceMember> {
  const prisma = getPrismaClient();
  const target = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    include: { user: { select: { id: true, email: true, displayName: true } } },
  });

  if (!target) {
    throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Member not found.');
  }

  if (targetUserId === actorUserId) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot change your own role.');
  }

  if (!canManageMember(actorRole, target.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot manage a member with that role.');
  }

  if (!canGrantRole(actorRole, role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot grant that role.');
  }

  if (role === target.role) {
    // Idempotent: the requested role is already the member's role.
    return memberFromMembership(target);
  }

  try {
    if (target.role === 'OWNER' && role !== 'OWNER') {
      // Defence in depth, currently unreachable: self-change is refused above,
      // and managing another OWNER needs a rank above OWNER, which no role has.
      // It becomes reachable if an ownership-transfer flow ever allows one owner
      // to demote another, so the invariant stays in place for that flow.
      const updated = await prisma.$transaction(async (tx) => {
        // Count then write in one transaction. This is not atomic under true
        // concurrency: two transactions can each read two owners and each write,
        // leaving zero. A database-level guard is the documented Later remedy.
        const owners = await tx.membership.count({
          where: { workspaceId, role: 'OWNER' },
        });

        if (owners === 1) {
          throw new HttpError(409, 'LAST_OWNER', 'A workspace must keep at least one owner.');
        }

        return tx.membership.update({
          where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
          data: { role },
          include: { user: { select: { id: true, email: true, displayName: true } } },
        });
      });

      return memberFromMembership(updated);
    }

    const updated = await prisma.membership.update({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
      data: { role },
      include: { user: { select: { id: true, email: true, displayName: true } } },
    });

    return memberFromMembership(updated);
  } catch (error) {
    // The target can disappear between the lookup and the write; translate the
    // missing-record error instead of letting it become a 500.
    if (isMissingMembership(error)) {
      throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Member not found.');
    }

    throw error;
  }
}

/**
 * Removes a membership: somebody else's, which needs the manage rule, or the
 * caller's own (leaving), which any member may do.
 *
 * The last-owner check also covers leaving: a sole `OWNER` deleting their own
 * membership is refused with `409 LAST_OWNER`. Removing another `OWNER` is
 * already blocked by the manage rule, so this count is only reached for a
 * self-removal.
 */
export async function removeWorkspaceMember(
  actorRole: Role,
  actorUserId: string,
  workspaceId: string,
  targetUserId: string,
): Promise<void> {
  const prisma = getPrismaClient();
  const target = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    include: { user: { select: { id: true, email: true, displayName: true } } },
  });

  if (!target) {
    throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Member not found.');
  }

  if (targetUserId !== actorUserId && !canManageMember(actorRole, target.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot remove a member with that role.');
  }

  try {
    if (target.role === 'OWNER') {
      await prisma.$transaction(async (tx) => {
        // Count then delete in one transaction, with the same documented
        // non-atomicity under concurrency as the demotion path.
        const owners = await tx.membership.count({
          where: { workspaceId, role: 'OWNER' },
        });

        if (owners === 1) {
          throw new HttpError(409, 'LAST_OWNER', 'A workspace must keep at least one owner.');
        }

        await tx.membership.delete({
          where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
        });
      });

      return;
    }

    await prisma.membership.delete({
      where: { workspaceId_userId: { workspaceId, userId: targetUserId } },
    });
  } catch (error) {
    // The row can disappear between the lookup and the write; report the same
    // 404 the lookup would have produced rather than a 500.
    if (isMissingMembership(error)) {
      throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Member not found.');
    }

    throw error;
  }
}
