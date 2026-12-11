import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  createTaskSchema,
  taskListQuerySchema,
  taskParamsSchema,
  updateTaskSchema,
} from '../../modules/tasks/tasks.schemas.js';
import { projectParamsSchema } from '../../modules/projects/projects.schemas.js';
import { SESSION_SECURITY_SCHEME, TAGS } from '../constants.js';
import { errorResponse, jsonResponse } from '../responses.js';
import { dataEnvelope, taskSummarySchema } from '../schemas.js';

const session = [{ [SESSION_SECURITY_SCHEME]: [] }];

const taskEnvelope = dataEnvelope(
  z.object({
    task: taskSummarySchema,
  }),
);

const taskPage = dataEnvelope(
  z.object({
    tasks: z.array(taskSummarySchema),
    nextCursor: z.uuid().nullable().meta({
      description: 'Id of the last row on this page, or null on the last page.',
    }),
  }),
);

export function registerTaskPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/projects/{projectId}/tasks',
    tags: [TAGS.tasks],
    summary: 'List tasks',
    description:
      'Requires MEMBER. Deleted tasks never appear. `assignee` accepts `any`, `me`, `unassigned` or a member’s UUID. Search matches title or description, case-insensitively.',
    security: session,
    request: {
      params: projectParamsSchema,
      query: taskListQuerySchema,
    },
    responses: {
      200: jsonResponse('One page of tasks.', taskPage),
      400: errorResponse('A query parameter is invalid.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces/{workspaceId}/projects/{projectId}/tasks',
    tags: [TAGS.tasks],
    summary: 'Create a task',
    description:
      'Requires MEMBER. An assignee must be an active member of this workspace. An archived project rejects new tasks with 409 PROJECT_ARCHIVED.',
    security: session,
    request: {
      params: projectParamsSchema,
      body: {
        content: {
          'application/json': { schema: createTaskSchema },
        },
      },
    },
    responses: {
      201: jsonResponse('The task was created.', taskEnvelope),
      400: errorResponse('The body is invalid, or the assignee is not a member.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
      409: errorResponse('The project is archived (PROJECT_ARCHIVED).'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
    tags: [TAGS.tasks],
    summary: 'Read one task',
    description:
      'Requires MEMBER. A task from another project or workspace answers 404, exactly like a missing id.',
    security: session,
    request: { params: taskParamsSchema },
    responses: {
      200: jsonResponse('The task.', taskEnvelope),
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such task in this project, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
    tags: [TAGS.tasks],
    summary: 'Update a task',
    description:
      'Requires MEMBER. Send at least one field. Null clears a nullable column; omitting it leaves it unchanged. An archived project rejects changes with 409.',
    security: session,
    request: {
      params: taskParamsSchema,
      body: {
        content: {
          'application/json': { schema: updateTaskSchema },
        },
      },
    },
    responses: {
      200: jsonResponse('The updated task.', taskEnvelope),
      400: errorResponse('The body or an id is invalid, or the assignee is not a member.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such task in this project, or the caller is not a member.'),
      409: errorResponse('The project is archived (PROJECT_ARCHIVED).'),
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
    tags: [TAGS.tasks],
    summary: 'Delete a task',
    description:
      'Requires ADMIN or OWNER. Deletion is soft: the row keeps history, and every read filters it out. A second delete answers 404. An archived project rejects changes with 409.',
    security: session,
    request: { params: taskParamsSchema },
    responses: {
      204: { description: 'The task is soft-deleted.' },
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller’s role is too low.'),
      404: errorResponse('No such task in this project, or the caller is not a member.'),
      409: errorResponse('The project is archived (PROJECT_ARCHIVED).'),
    },
  });
}
