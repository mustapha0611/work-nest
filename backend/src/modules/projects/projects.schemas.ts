import { z } from 'zod';
import { paginationQuerySchema } from '../../lib/pagination.js';

/**
 * The list filter is a small closed set rather than a raw status value: `all`
 * is not a database status, it is the absence of a filter, so the schema owns
 * that translation instead of the query.
 */
export const projectStatusFilterSchema = z.enum(['active', 'archived', 'all']).default('active');

/**
 * `q`, `cursor` and `limit` come from the shared pagination contract; `status`
 * is the project-specific filter layered on top.
 */
export const projectListQuerySchema = paginationQuerySchema.extend({
  status: projectStatusFilterSchema,
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
});

/**
 * A patch may change the name, the description, or both. An explicit `null`
 * clears the description; omitting it leaves the column untouched. The refine
 * rejects an empty body so `PATCH` cannot succeed while doing nothing.
 */
export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: 'Provide at least one field to update.',
  });

export const projectParamsSchema = z.object({
  workspaceId: z.uuid(),
  projectId: z.uuid(),
});
