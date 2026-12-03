import { z } from 'zod';
import { paginationQuerySchema } from '../../lib/pagination.js';

/**
 * The stored enums and the query filters are deliberately separate types.
 * `all` is not a status; it is the absence of a predicate, so the schema owns
 * that translation instead of the database.
 */
export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

/**
 * A task due date is a calendar day, not an instant. Accepting `YYYY-MM-DD`
 * keeps the client's date input honest and avoids timezone drift: the service
 * stores it at UTC midnight and the API returns the same day to everyone.
 *
 * The `refine` rejects dates the regex accepts but the calendar does not, such
 * as `2026-02-31`, by round-tripping the parsed date.
 */
const dueDateSchema = z.iso.date().refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Use a real calendar date.');

export const createTaskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  status: taskStatusSchema.default('TODO'),
  priority: taskPrioritySchema.default('MEDIUM'),
  dueDate: dueDateSchema.nullable().optional(),
  assigneeId: z.uuid().nullable().optional(),
});

/**
 * A patch may change any subset of the editable fields. `null` clears a
 * nullable column; omitting it leaves the column untouched. The refine rejects
 * an empty body so `PATCH` cannot succeed while doing nothing.
 */
export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: dueDateSchema.nullable().optional(),
    assigneeId: z.uuid().nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Provide at least one field to update.',
  });

export const taskListQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE', 'all']).default('all'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT', 'all']).default('all'),
  assignee: z.union([z.enum(['any', 'me', 'unassigned']), z.uuid()]).default('any'),
});

export const taskParamsSchema = z.object({
  workspaceId: z.uuid(),
  projectId: z.uuid(),
  taskId: z.uuid(),
});
