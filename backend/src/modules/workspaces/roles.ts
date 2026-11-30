import type { Role } from '../../generated/prisma/enums.js';

/**
 * Numeric rank for each role.
 *
 * The authorisation rules compare ranks instead of writing a truth table at
 * every call site: a rule expressed as "rank above the target" cannot quietly
 * disagree with the same rule written out somewhere else.
 */
export const ROLE_RANK: Record<Role, number> = {
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

/** Whether `role` is at least as powerful as `minimum`. */
export function hasRoleAtLeast(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/**
 * Whether `actor` may act on a member whose current role is `target`.
 *
 * Strictly above, never equal: an `ADMIN` manages `MEMBER`s but not another
 * `ADMIN`. Nobody outranks an `OWNER`, so no member can manage one; the
 * service's self-change guard covers the remaining case.
 */
export function canManageMember(actor: Role, target: Role): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[target];
}

/**
 * Whether `actor` may grant `granted`.
 *
 * Strictly above, with one deliberate exception: an `OWNER` may grant `OWNER`.
 * Without it the first owner could never promote a successor, and the workspace
 * could never gain a co-owner.
 */
export function canGrantRole(actor: Role, granted: Role): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[granted] || (actor === 'OWNER' && granted === 'OWNER');
}
