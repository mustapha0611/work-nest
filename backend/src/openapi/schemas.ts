import { z } from 'zod';

/**
 * Shared response schemas for the OpenAPI document.
 *
 * Requests reuse the Zod schemas that already validate the API, so the
 * document cannot describe a body the controller would reject differently.
 * Responses are described here because the runtime DTOs are TypeScript
 * interfaces; these schemas are their public, machine-readable mirror.
 *
 * `.meta({ id })` is Zod 4's native metadata and is what the OpenAPI generator
 * uses to put a schema in `components/schemas` and reference it by name.
 */
export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z
        .string()
        .meta({ description: 'Stable, machine-readable identifier.', example: 'NOT_FOUND' }),
      message: z.string().meta({ description: 'Safe to show to a user.' }),
      details: z
        .array(z.unknown())
        .optional()
        .meta({ description: 'Optional context, such as validation issues.' }),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'Every API error uses this envelope.' });

/** The user shape the API publishes; never a password hash or session data. */
export const publicUserSchema = z
  .object({
    id: z.uuid(),
    email: z.email(),
    displayName: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'PublicUser' });

export const workspaceRoleSchema = z.enum(['MEMBER', 'ADMIN', 'OWNER']);

export const workspaceSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    role: workspaceRoleSchema.meta({ description: "The caller's role in this workspace." }),
    memberCount: z.number().int().min(1),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'WorkspaceSummary' });

export const workspaceMemberSchema = z
  .object({
    userId: z.uuid(),
    email: z.email(),
    displayName: z.string(),
    role: workspaceRoleSchema,
    joinedAt: z.iso.datetime(),
  })
  .meta({ id: 'WorkspaceMember' });

export const projectStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);

export const projectSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    status: projectStatusSchema,
    archivedAt: z.iso.datetime().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: 'ProjectSummary' });

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export const taskPrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

export const taskUserSchema = z
  .object({
    id: z.uuid(),
    displayName: z.string(),
  })
  .meta({ id: 'TaskUser', description: 'The narrow user shape a task embeds.' });

export const taskSummarySchema = z
  .object({
    id: z.uuid(),
    projectId: z.uuid(),
    title: z.string(),
    description: z.string().nullable(),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
    dueDate: z.iso.date().nullable().meta({ description: 'A calendar day in UTC.' }),
    assignee: taskUserSchema.nullable(),
    createdBy: taskUserSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    deletedAt: z.iso.datetime().nullable(),
  })
  .meta({ id: 'TaskSummary' });

export const dashboardProjectCountsSchema = z
  .object({
    active: z.number().int().min(0),
    archived: z.number().int().min(0),
  })
  .meta({ id: 'DashboardProjectCounts' });

export const dashboardTaskCountsSchema = z
  .object({
    todo: z.number().int().min(0),
    inProgress: z.number().int().min(0),
    done: z.number().int().min(0),
    overdue: z
      .number()
      .int()
      .min(0)
      .meta({ description: 'Non-done tasks whose due date is before today in UTC.' }),
  })
  .meta({ id: 'DashboardTaskCounts' });

export const dashboardRecentTaskSchema = z
  .object({
    id: z.uuid(),
    projectId: z.uuid(),
    projectName: z.string(),
    title: z.string(),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
    dueDate: z.iso.date().nullable(),
    assignee: taskUserSchema.nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'DashboardRecentTask' });

export const workspaceDashboardSchema = z
  .object({
    projectCounts: dashboardProjectCountsSchema,
    taskCounts: dashboardTaskCountsSchema,
    recentTasks: z.array(dashboardRecentTaskSchema).max(5),
  })
  .meta({ id: 'WorkspaceDashboard' });

/** A successful response wraps its payload in `data`. */
export function dataEnvelope<T extends z.ZodType>(inner: T) {
  return z.object({ data: inner });
}
