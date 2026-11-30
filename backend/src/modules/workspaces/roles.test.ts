import { describe, expect, it } from 'vitest';
import { ROLE_RANK, canGrantRole, canManageMember, hasRoleAtLeast } from './roles.js';

describe('ROLE_RANK', () => {
  it('orders MEMBER below ADMIN below OWNER', () => {
    expect(ROLE_RANK.MEMBER).toBeLessThan(ROLE_RANK.ADMIN);
    expect(ROLE_RANK.ADMIN).toBeLessThan(ROLE_RANK.OWNER);
  });
});

describe('hasRoleAtLeast', () => {
  it('accepts a role at or above the minimum', () => {
    expect(hasRoleAtLeast('MEMBER', 'MEMBER')).toBe(true);
    expect(hasRoleAtLeast('ADMIN', 'MEMBER')).toBe(true);
    expect(hasRoleAtLeast('ADMIN', 'ADMIN')).toBe(true);
    expect(hasRoleAtLeast('OWNER', 'MEMBER')).toBe(true);
    expect(hasRoleAtLeast('OWNER', 'OWNER')).toBe(true);
  });

  it('rejects a role below the minimum', () => {
    expect(hasRoleAtLeast('MEMBER', 'ADMIN')).toBe(false);
    expect(hasRoleAtLeast('MEMBER', 'OWNER')).toBe(false);
    expect(hasRoleAtLeast('ADMIN', 'OWNER')).toBe(false);
  });
});

describe('canManageMember', () => {
  it('allows acting on a strictly lower role', () => {
    expect(canManageMember('ADMIN', 'MEMBER')).toBe(true);
    expect(canManageMember('OWNER', 'MEMBER')).toBe(true);
    expect(canManageMember('OWNER', 'ADMIN')).toBe(true);
  });

  it('refuses equal and higher roles', () => {
    expect(canManageMember('MEMBER', 'MEMBER')).toBe(false);
    expect(canManageMember('MEMBER', 'ADMIN')).toBe(false);
    expect(canManageMember('MEMBER', 'OWNER')).toBe(false);
    expect(canManageMember('ADMIN', 'ADMIN')).toBe(false);
    expect(canManageMember('ADMIN', 'OWNER')).toBe(false);
    expect(canManageMember('OWNER', 'OWNER')).toBe(false);
  });
});

describe('canGrantRole', () => {
  it('allows granting a strictly lower role', () => {
    expect(canGrantRole('ADMIN', 'MEMBER')).toBe(true);
    expect(canGrantRole('OWNER', 'MEMBER')).toBe(true);
    expect(canGrantRole('OWNER', 'ADMIN')).toBe(true);
  });

  it('allows only an OWNER to grant OWNER', () => {
    expect(canGrantRole('OWNER', 'OWNER')).toBe(true);
    expect(canGrantRole('ADMIN', 'OWNER')).toBe(false);
    expect(canGrantRole('MEMBER', 'OWNER')).toBe(false);
  });

  it('refuses a role at or above the actor', () => {
    expect(canGrantRole('MEMBER', 'MEMBER')).toBe(false);
    expect(canGrantRole('MEMBER', 'ADMIN')).toBe(false);
    expect(canGrantRole('ADMIN', 'ADMIN')).toBe(false);
  });
});
