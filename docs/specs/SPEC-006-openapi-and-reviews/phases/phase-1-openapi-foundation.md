# Phase 1: OpenAPI foundation

**Status:** awaiting_approval
**Depends on:** SPEC-006 approval of the two OpenAPI packages

## Goal

A generated OpenAPI 3.1 document exists at `GET /api/openapi.json`, a development Swagger UI is
available at `/api/docs`, and health plus auth operations are documented. The foundation is shaped so
phase 2 only adds path modules.

## Files

### Create

- `backend/src/openapi/registry.ts` — registry factory, security scheme, reusable components.
- `backend/src/openapi/schemas.ts` — shared Zod response schemas (envelopes, errors, public user).
- `backend/src/openapi/paths/health.ts` — `GET /health`.
- `backend/src/openapi/paths/auth.ts` — login, logout, me.
- `backend/src/openapi/document.ts` — builds the 3.1 document from the registry.
- `backend/src/openapi/docs-router.ts` — `/openapi.json` plus non-production Swagger UI.
- `backend/src/openapi/openapi.test.ts` — build and contract tests.

### Modify

- `backend/src/routes/index.ts` — mount the docs router before the module routers.
- `backend/package.json` and `package-lock.json` — the approved OpenAPI packages.

### Do not touch

- Any existing Zod request schema, controller, service or route behavior.
- `backend/prisma/**`.

## Requirements

- `createOpenApiRegistry(env)` registers a `sessionCookie` API-key security scheme using
  `env.SESSION_COOKIE_NAME`, and the shared `ErrorResponse` component.
- `buildOpenApiDocument(env)` returns an OpenAPI 3.1 document with `info`, a relative `/api` server,
  tags and the phase-1 paths.
- `GET /api/openapi.json` returns the document as JSON with no authentication.
- `GET /api/docs` serves Swagger UI **only** when `NODE_ENV !== 'production'`; in production the
  route is not mounted and answers 404. Swagger UI is allowed to run without the app's CSP because
  it is a development-only page; no other route's headers change.
- Health, login, logout and me responses/requests are described, including `400`, `401`, `429` and
  `204` where they apply.
- The test suite proves the document builds, has the expected operations for this phase, uses the
  configured cookie name, and contains no `passwordHash`, `password` or session-token property.

## Acceptance criteria

- [x] `GET /api/openapi.json` returns `openapi: 3.1.x`, `info`, `servers`, `paths` and components.
- [x] The security scheme uses the configured cookie name.
- [x] `/api/docs` returns HTML in development and 404 when `NODE_ENV=production`.
- [x] Health and auth operations, request bodies, responses and errors are present.
- [x] The document contains no secret-shaped fields.
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
Manual: curl /api/openapi.json and open /api/docs in development
```

## Notes for the implementer

- Use `OpenApiGeneratorV31`, not V3: Zod 4 emits JSON Schema.
- Zod 4's `.meta({ id, description })` is enough; `extendZodWithOpenApi` is only needed for
  parameter metadata. Prefer native `.meta()` where possible.
- Reuse the existing request schemas (`loginSchema`, param schemas) so the document cannot describe
  a different body than the controller validates.
- Do not import `swagger-ui-express` into modules that tests load in production mode without a plan;
  keep it in the docs router.
