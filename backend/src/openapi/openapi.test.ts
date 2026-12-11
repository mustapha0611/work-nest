import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../lib/logger.js';
import { buildOpenApiDocument } from './document.js';

interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string };
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, Record<string, unknown>>>;
  components: {
    securitySchemes: Record<string, { type: string; in: string; name: string }>;
    schemas: Record<string, Record<string, unknown>>;
  };
}

interface Parameter {
  name: string;
  in: string;
  required?: boolean;
  schema?: Record<string, unknown>;
}

interface Operation {
  security?: Array<Record<string, unknown>>;
  parameters?: Parameter[];
  responses?: Record<string, unknown>;
  requestBody?: {
    content?: Record<string, { schema?: { properties?: Record<string, unknown> } }>;
  };
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;

/**
 * The contract's complete surface.
 *
 * The test compares this list with what the generator actually emits, both ways,
 * so a missing operation and a stray one both fail. Express 5 does not expose
 * mount paths on router layers, so walking the app would be guesswork; this list
 * is kept honest by the manual route-file comparison recorded in PROGRESS.md.
 */
const EXPECTED_OPERATIONS = [
  'GET /health',
  'POST /auth/login',
  'POST /auth/logout',
  'GET /auth/me',
  'GET /workspaces',
  'POST /workspaces',
  'GET /workspaces/{workspaceId}',
  'GET /workspaces/{workspaceId}/dashboard',
  'GET /workspaces/{workspaceId}/members',
  'POST /workspaces/{workspaceId}/members',
  'PATCH /workspaces/{workspaceId}/members/{userId}',
  'DELETE /workspaces/{workspaceId}/members/{userId}',
  'GET /workspaces/{workspaceId}/projects',
  'POST /workspaces/{workspaceId}/projects',
  'GET /workspaces/{workspaceId}/projects/{projectId}',
  'PATCH /workspaces/{workspaceId}/projects/{projectId}',
  'POST /workspaces/{workspaceId}/projects/{projectId}/archive',
  'POST /workspaces/{workspaceId}/projects/{projectId}/restore',
  'GET /workspaces/{workspaceId}/projects/{projectId}/tasks',
  'POST /workspaces/{workspaceId}/projects/{projectId}/tasks',
  'GET /workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
  'PATCH /workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
  'DELETE /workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
];

function buildEnv(nodeEnv: 'test' | 'production' = 'test') {
  return loadEnv({
    NODE_ENV: nodeEnv,
    LOG_LEVEL: 'error',
    APP_ORIGIN: nodeEnv === 'production' ? 'https://worknest.example' : 'http://localhost:4200',
    ...(nodeEnv === 'production'
      ? { DATABASE_URL: 'postgresql://worknest:secret@db.example:5432/worknest?schema=public' }
      : {}),
  });
}

function buildApp(nodeEnv: 'test' | 'production' = 'test') {
  const env = buildEnv(nodeEnv);
  return createApp({ env, logger: createLogger(env.LOG_LEVEL) });
}

function documentFor(nodeEnv: 'test' | 'production' = 'test'): OpenApiDocument {
  return buildOpenApiDocument(buildEnv(nodeEnv)) as unknown as OpenApiDocument;
}

function operation(document: OpenApiDocument, path: string, method: string): Operation {
  const pathItem = document.paths[path];
  expect(pathItem, `path ${path}`).toBeDefined();
  const value = pathItem?.[method];
  expect(value, `${method.toUpperCase()} ${path}`).toBeDefined();
  return value as Operation;
}

function actualOperations(document: OpenApiDocument): string[] {
  const found: string[] = [];

  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const method of HTTP_METHODS) {
      if (pathItem[method]) {
        found.push(`${method.toUpperCase()} ${path}`);
      }
    }
  }

  return found.sort();
}

function queryParameterNames(operationUnderTest: Operation): string[] {
  return (operationUnderTest.parameters ?? [])
    .filter((parameter) => parameter.in === 'query')
    .map((parameter) => parameter.name)
    .sort();
}

describe('buildOpenApiDocument', () => {
  it('generates an OpenAPI 3.1 document with info and a relative server', () => {
    const document = documentFor();

    expect(document.openapi).toMatch(/^3\.1\./);
    expect(document.info.title).toBe('WorkNest API');
    expect(document.info.version).toBe('0.1.0');
    expect(document.servers[0]?.url).toBe('/api');
  });

  it('uses the configured session cookie as an API-key security scheme', () => {
    const document = documentFor();

    expect(document.components.securitySchemes.sessionCookie).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: 'wn_session',
    });
  });

  it('documents exactly the operations the API mounts', () => {
    const document = documentFor();

    expect(actualOperations(document)).toEqual([...EXPECTED_OPERATIONS].sort());
  });

  it('describes the login body and its failure statuses', () => {
    const document = documentFor();
    const login = operation(document, '/auth/login', 'post');
    const schema = login.requestBody?.content?.['application/json']?.schema;

    expect(schema?.properties).toHaveProperty('email');
    expect(schema?.properties).toHaveProperty('password');
    expect(login.responses).toHaveProperty('200');
    expect(login.responses).toHaveProperty('400');
    expect(login.responses).toHaveProperty('401');
    expect(login.responses).toHaveProperty('429');
  });

  it('marks workspace-scoped operations as cookie-protected', () => {
    const document = documentFor();

    for (const path of [
      '/auth/me',
      '/workspaces',
      '/workspaces/{workspaceId}/dashboard',
      '/workspaces/{workspaceId}/projects',
      '/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}',
    ]) {
      const method = path === '/workspaces' ? 'post' : 'get';
      expect(operation(document, path, method).security, `${method} ${path}`).toEqual([
        { sessionCookie: [] },
      ]);
    }
  });

  it('mirrors the project list filters as query parameters', () => {
    const document = documentFor();
    const list = operation(document, '/workspaces/{workspaceId}/projects', 'get');

    expect(queryParameterNames(list)).toEqual(['cursor', 'limit', 'q', 'status']);
  });

  it('mirrors the task list filters as query parameters', () => {
    const document = documentFor();
    const list = operation(document, '/workspaces/{workspaceId}/projects/{projectId}/tasks', 'get');

    expect(queryParameterNames(list)).toEqual([
      'assignee',
      'cursor',
      'limit',
      'priority',
      'q',
      'status',
    ]);
  });

  it('describes creates as 201 and destructive deletes as 204', () => {
    const document = documentFor();

    expect(operation(document, '/workspaces', 'post').responses).toHaveProperty('201');
    expect(
      operation(document, '/workspaces/{workspaceId}/members', 'post').responses,
    ).toHaveProperty('201');
    expect(
      operation(document, '/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}', 'delete')
        .responses,
    ).toHaveProperty('204');
    expect(operation(document, '/auth/logout', 'post').responses).toHaveProperty('204');
  });

  it('records the archived-project refusal on task mutations', () => {
    const document = documentFor();

    for (const [path, method] of [
      ['/workspaces/{workspaceId}/projects/{projectId}/tasks', 'post'],
      ['/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}', 'patch'],
      ['/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}', 'delete'],
    ] as const) {
      expect(operation(document, path, method).responses, `${method} ${path}`).toHaveProperty(
        '409',
      );
    }
  });

  it('caps the dashboard recent-task list at five', () => {
    const document = documentFor();
    const recentTasks = document.components.schemas.WorkspaceDashboard;

    expect(JSON.stringify(recentTasks)).toContain('"maxItems":5');
  });

  it('contains no password hash, token or cookie value', () => {
    const serialised = JSON.stringify(documentFor());

    expect(serialised).not.toContain('passwordHash');
    expect(serialised).not.toContain('sessionToken');
    expect(serialised).not.toContain('"token"');
    expect(serialised).not.toContain('wn_session=');
  });
});

describe('GET /api/openapi.json', () => {
  it('serves the document as JSON', async () => {
    const response = await request(buildApp()).get('/api/openapi.json');
    const body = response.body as OpenApiDocument;

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(body.info.title).toBe('WorkNest API');
  });

  it('stays available in production', async () => {
    const response = await request(buildApp('production')).get('/api/openapi.json');

    expect(response.status).toBe(200);
  });
});

describe('GET /api/docs', () => {
  it('serves the interactive reference outside production', async () => {
    const response = await request(buildApp()).get('/api/docs/');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
  });

  it('is not mounted in production', async () => {
    const response = await request(buildApp('production')).get('/api/docs/');

    expect(response.status).toBe(404);
  });
});
