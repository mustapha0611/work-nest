import { z } from 'zod';

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

/**
 * Route parameters are untrusted input too. Validating the UUID here means a
 * malformed id is a 400 before it ever reaches the database as a query.
 */
export const workspaceIdParamSchema = z.object({
  workspaceId: z.uuid(),
});

const memberRoleSchema = z.enum(['MEMBER', 'ADMIN', 'OWNER']);

/**
 * Adding a member takes an email, not an id, because the client should not have
 * to know internal user ids. Trim and lower-case before the email check so
 * `  Alice@Example.com ` resolves the same account as `alice@example.com`;
 * `max(254)` is the longest address the RFCs allow.
 */
export const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: memberRoleSchema.default('MEMBER'),
});

export const updateMemberRoleSchema = z.object({
  role: memberRoleSchema,
});

export const memberParamsSchema = z.object({
  workspaceId: z.uuid(),
  userId: z.uuid(),
});
