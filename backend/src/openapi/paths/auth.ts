import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { loginSchema } from '../../modules/auth/auth.schemas.js';
import { SESSION_SECURITY_SCHEME, TAGS } from '../constants.js';
import { errorResponse, jsonResponse } from '../responses.js';
import { dataEnvelope, publicUserSchema } from '../schemas.js';

const session = [{ [SESSION_SECURITY_SCHEME]: [] }];

export function registerAuthPaths(registry: OpenAPIRegistry): void {
  registry.registerPath({
    method: 'post',
    path: '/auth/login',
    tags: [TAGS.auth],
    summary: 'Sign in',
    description:
      'Checks the credentials and sets the session token as an HttpOnly cookie. The token is never returned in the body.',
    request: {
      body: {
        content: {
          'application/json': { schema: loginSchema },
        },
      },
    },
    responses: {
      200: jsonResponse(
        'Signed in. The session cookie is set on the response.',
        dataEnvelope(z.object({ user: publicUserSchema })),
      ),
      400: errorResponse('The request body is invalid.'),
      401: errorResponse('The email or password is wrong.'),
      429: errorResponse('Too many sign-in attempts. Try again later.'),
    },
  });

  registry.registerPath({
    method: 'post',
    path: '/auth/logout',
    tags: [TAGS.auth],
    summary: 'Sign out',
    description:
      'Revokes the current session when a token is present and always clears the cookie. It is public and idempotent, so an expired session can still sign out.',
    responses: {
      204: { description: 'The session is gone and the cookie is cleared.' },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/auth/me',
    tags: [TAGS.auth],
    summary: 'Current user',
    description: 'What the client calls on startup to answer "am I still signed in?".',
    security: session,
    responses: {
      200: jsonResponse('The signed-in user.', dataEnvelope(z.object({ user: publicUserSchema }))),
      401: errorResponse('No session, or the session is unknown or expired.'),
    },
  });
}
