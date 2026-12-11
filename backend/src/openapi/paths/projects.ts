import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  createProjectSchema,
  projectListQuerySchema,
  projectParamsSchema,
  updateProjectSchema,
} from '../../modules/projects/projects.schemas.js';
import { workspaceIdParamSchema } from '../../modules/workspaces/workspaces.schemas.js';
import { SESSION_SECURITY_SCHEME, TAGS } from '../constants.js';
import { errorResponse, jsonResponse } from '../responses.js';
import { dataEnvelope, projectSummarySchema } from '../schemas.js';

const session = [{ [SESSION_SECURITY_SCHEME]: [] }];

const projectEnvelope = dataEnvelope(
  z.object({
    project: projectSummarySchema,
  }),
);

const projectPage = dataEnvelope(
  z.object({
    projects: z.array(projectSummarySchema),
    nextCursor: z.uuid().nullable().meta({
      description: 'Id of the last row on this page, or null on the last page.',
    }),
  }),
);

export function registerProjectPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/projects',
    tags: [TAGS.projects],
    summary: 'List projects',
    description:
      'Requires MEMBER. `status` defaults to active. Search matches name or description, case-insensitively. Keyset paging is newest first.',
    security: session,
    request: {
      params: workspaceIdParamSchema,
      query: projectListQuerySchema,
    },
    responses: {
      200: jsonResponse('One page of projects.', projectPage),
      400: errorResponse('A query parameter is invalid.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces/{workspaceId}/projects',
    tags: [TAGS.projects],
    summary: 'Create a project',
    description: 'Requires ADMIN or OWNER.',
    security: session,
    request: {
      params: workspaceIdParamSchema,
      body: {
        content: {
          'application/json': { schema: createProjectSchema },
        },
      },
    },
    responses: {
      201: jsonResponse('The project was created.', projectEnvelope),
      400: errorResponse('The name or description is invalid.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller’s role is too low.'),
      404: errorResponse('No such workspace, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/projects/{projectId}',
    tags: [TAGS.projects],
    summary: 'Read one project',
    description: 'Requires MEMBER. A project id from another workspace answers 404.',
    security: session,
    request: { params: projectParamsSchema },
    responses: {
      200: jsonResponse('The project.', projectEnvelope),
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/workspaces/{workspaceId}/projects/{projectId}',
    tags: [TAGS.projects],
    summary: 'Update a project',
    description:
      'Requires ADMIN or OWNER. Send at least one field. An explicit null description clears it; omitting it leaves it unchanged.',
    security: session,
    request: {
      params: projectParamsSchema,
      body: {
        content: {
          'application/json': { schema: updateProjectSchema },
        },
      },
    },
    responses: {
      200: jsonResponse('The updated project.', projectEnvelope),
      400: errorResponse('The body or an id is invalid.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller’s role is too low.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces/{workspaceId}/projects/{projectId}/archive',
    tags: [TAGS.projects],
    summary: 'Archive a project',
    description:
      'Requires ADMIN or OWNER. Archiving twice is a no-op and keeps the original archivedAt.',
    security: session,
    request: { params: projectParamsSchema },
    responses: {
      200: jsonResponse('The archived project.', projectEnvelope),
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller’s role is too low.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces/{workspaceId}/projects/{projectId}/restore',
    tags: [TAGS.projects],
    summary: 'Restore a project',
    description: 'Requires ADMIN or OWNER. Restoring an active project is a no-op.',
    security: session,
    request: { params: projectParamsSchema },
    responses: {
      200: jsonResponse('The restored project.', projectEnvelope),
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller’s role is too low.'),
      404: errorResponse('No such workspace or project, or the caller is not a member.'),
    },
  });
}
