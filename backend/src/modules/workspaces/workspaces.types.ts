import type { Role } from '../../generated/prisma/enums.js';

/**
 * The workspace shape the API exposes.
 *
 * Kept separate from the database record so no relation object, and no future
 * private column, can leak by accident. `createdAt` is serialised here rather
 * than by the database driver.
 */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: Role;
  memberCount: number;
  createdAt: string;
}

interface WorkspaceSummaryInput {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  role: Role;
  memberCount: number;
}

export function toWorkspaceSummary(input: WorkspaceSummaryInput): WorkspaceSummary {
  return {
    id: input.id,
    name: input.name,
    slug: input.slug,
    role: input.role,
    memberCount: input.memberCount,
    createdAt: input.createdAt.toISOString(),
  };
}

/**
 * One row of a workspace's member list.
 *
 * Assembled from the membership and a deliberately narrow slice of the user
 * row. The mapper takes the pieces separately, so a future `include: { user }`
 * cannot accidentally serialise `passwordHash`, sessions or other internals.
 */
export interface WorkspaceMember {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  joinedAt: string;
}

interface WorkspaceMemberInput {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  joinedAt: Date;
}

export function toWorkspaceMember(input: WorkspaceMemberInput): WorkspaceMember {
  return {
    userId: input.userId,
    email: input.email,
    displayName: input.displayName,
    role: input.role,
    joinedAt: input.joinedAt.toISOString(),
  };
}
