/**
 * The role the signed-in user holds inside a workspace.
 *
 * Mirrors the backend `Role` enum. The UI uses it for a label only; every
 * permission decision happens on the server behind the membership gate.
 */
export type WorkspaceRole = 'MEMBER' | 'ADMIN' | 'OWNER';

/**
 * A workspace as the API describes it to the caller.
 *
 * `role` and `memberCount` are already scoped to the signed-in user, so the
 * client renders them instead of deriving access from them.
 */
export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  memberCount: number;
  createdAt: string;
}

/**
 * One row of a workspace's member list.
 *
 * `userId` is the account id, which is also the id used by the role/remove
 * endpoints. The API sends only these five fields, never a password hash or a
 * session.
 */
export interface WorkspaceMember {
  userId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  joinedAt: string;
}

const ROLES: readonly WorkspaceRole[] = ['MEMBER', 'ADMIN', 'OWNER'];

/** Narrows untrusted input, such as a `<select>` value, to a known role. */
export function isWorkspaceRole(value: string): value is WorkspaceRole {
  return (ROLES as readonly string[]).includes(value);
}

/** The same ranking the server uses. UI-only: the API re-checks every action. */
const ROLE_RANK: Record<WorkspaceRole, number> = { MEMBER: 1, ADMIN: 2, OWNER: 3 };

/**
 * Answers "can this role do an ADMIN-level thing?" for rendering only.
 *
 * Kept next to the role type so the project and task sections cannot drift into
 * two subtly different rank tables.
 */
export function hasWorkspaceRoleAtLeast(role: WorkspaceRole, minimum: WorkspaceRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}
