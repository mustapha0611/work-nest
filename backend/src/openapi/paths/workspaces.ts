import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import {
  addMemberSchema,
  createWorkspaceSchema,
  memberParamsSchema,
  updateMemberRoleSchema,
  workspaceIdParamSchema,
} from '../../modules/workspaces/workspaces.schemas.js';
import { SESSION_SECURITY_SCHEME, TAGS } from '../constants.js';
import { errorResponse, jsonResponse } from '../responses.js';
import {
  dataEnvelope,
  workspaceDashboardSchema,
  workspaceMemberSchema,
  workspaceSummarySchema,
} from '../schemas.js';

const session = [{ [SESSION_SECURITY_SCHEME]: [] }];

const workspaceEnvelope = dataEnvelope(
  z.object({
    workspace: workspaceSummarySchema,
  }),
);

const memberEnvelope = dataEnvelope(
  z.object({
    member: workspaceMemberSchema,
  }),
);

export function registerWorkspacePaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'get',
    path: '/workspaces',
    tags: [TAGS.workspaces],
    summary: 'List my workspaces',
    description: 'Every workspace the caller is a member of, ordered by name.',
    security: session,
    responses: {
      200: jsonResponse(
        'The workspaces the caller belongs to.',
        dataEnvelope(z.object({ workspaces: z.array(workspaceSummarySchema) })),
      ),
      401: errorResponse('No session.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces',
    tags: [TAGS.workspaces],
    summary: 'Create a workspace',
    description: 'The creator becomes the first OWNER.',
    security: session,
    request: {
      body: {
        content: {
          'application/json': { schema: createWorkspaceSchema },
        },
      },
    },
    responses: {
      201: jsonResponse('The workspace was created.', workspaceEnvelope),
      400: errorResponse('The name is invalid.'),
      401: errorResponse('No session.'),
      409: errorResponse('A unique slug could not be generated (SLUG_TAKEN).'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}',
    tags: [TAGS.workspaces],
    summary: 'Read one workspace',
    description: 'Requires MEMBER. `role` is the caller’s role in this workspace.',
    security: session,
    request: { params: workspaceIdParamSchema },
    responses: {
      200: jsonResponse('The workspace.', workspaceEnvelope),
      400: errorResponse('`workspaceId` is not a UUID.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/dashboard',
    tags: [TAGS.dashboard],
    summary: 'Workspace overview',
    description:
      'Requires MEMBER. Archived projects are counted, but their tasks and soft-deleted tasks are excluded from live task counts and the recent list. `overdue` uses today’s UTC midnight; a task due today is not overdue.',
    security: session,
    request: { params: workspaceIdParamSchema },
    responses: {
      200: jsonResponse(
        'Counts and the five newest live tasks.',
        dataEnvelope(z.object({ dashboard: workspaceDashboardSchema })),
      ),
      400: errorResponse('`workspaceId` is not a UUID.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/workspaces/{workspaceId}/members',
    tags: [TAGS.members],
    summary: 'List members',
    description: 'Requires MEMBER. Ordered by role rank (OWNER, ADMIN, MEMBER), then by join date.',
    security: session,
    request: { params: workspaceIdParamSchema },
    responses: {
      200: jsonResponse(
        'The members of the workspace.',
        dataEnvelope(z.object({ members: z.array(workspaceMemberSchema) })),
      ),
      400: errorResponse('`workspaceId` is not a UUID.'),
      401: errorResponse('No session.'),
      404: errorResponse('No such workspace, or the caller is not a member.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/workspaces/{workspaceId}/members',
    tags: [TAGS.members],
    summary: 'Add a member',
    description:
      'Requires ADMIN or OWNER. Adds an existing, active account by email. Granting ADMIN or OWNER is reserved for OWNER; an ADMIN may add MEMBER only.',
    security: session,
    request: {
      params: workspaceIdParamSchema,
      body: {
        content: {
          'application/json': { schema: addMemberSchema },
        },
      },
    },
    responses: {
      201: jsonResponse('The new membership.', memberEnvelope),
      400: errorResponse('The email or role is invalid.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller cannot grant that role (FORBIDDEN).'),
      404: errorResponse('No such workspace, or no active account matches (USER_NOT_FOUND).'),
      409: errorResponse('The account is already a member (ALREADY_MEMBER).'),
    },
  });

  registry.registerPath({
    method: 'patch',
    path: '/workspaces/{workspaceId}/members/{userId}',
    tags: [TAGS.members],
    summary: 'Change a member role',
    description:
      'Requires MEMBER, then the service’s grant rule: act on roles ranked below yours, and only an OWNER may grant ADMIN or OWNER. Nobody may change their own role.',
    security: session,
    request: {
      params: memberParamsSchema,
      body: {
        content: {
          'application/json': { schema: updateMemberRoleSchema },
        },
      },
    },
    responses: {
      200: jsonResponse('The updated membership.', memberEnvelope),
      400: errorResponse('The role or an id is invalid.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller cannot change this member or grant this role.'),
      404: errorResponse('No such workspace, or the member is not in it (MEMBER_NOT_FOUND).'),
      409: errorResponse('The workspace must keep at least one owner (LAST_OWNER).'),
    },
  });

  registry.registerPath({
    method: 'delete',
    path: '/workspaces/{workspaceId}/members/{userId}',
    tags: [TAGS.members],
    summary: 'Remove a member or leave',
    description:
      'Requires MEMBER. Removing yourself is leaving, which every member may do. Removing someone else follows the role rule. The last OWNER cannot leave (409).',
    security: session,
    request: { params: memberParamsSchema },
    responses: {
      204: { description: 'The membership is gone.' },
      400: errorResponse('An id is not a UUID.'),
      401: errorResponse('No session.'),
      403: errorResponse('The caller cannot remove a member with that role.'),
      404: errorResponse('No such workspace, or the member is not in it (MEMBER_NOT_FOUND).'),
      409: errorResponse('The workspace must keep at least one owner (LAST_OWNER).'),
    },
  });
}
