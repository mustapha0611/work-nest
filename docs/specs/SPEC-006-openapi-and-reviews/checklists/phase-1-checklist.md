# Phase 1 checklist

## Files

- [x] Only the declared `openapi/` files, `routes/index.ts` and the two approved packages changed.
- [x] No controller, service, Zod request schema or Prisma file changed.

## Behavior

- [x] `GET /api/openapi.json` returns an OpenAPI 3.1 document.
- [x] The document has `info`, a relative `/api` server, tags and components.
- [x] The `sessionCookie` scheme uses `env.SESSION_COOKIE_NAME`.
- [x] Health, login, logout and me are documented with their status codes.
- [x] `/api/docs` serves Swagger UI outside production and 404 in production.
- [x] No `passwordHash`, password value or session token appears in the document.

## Validation

- [x] `npm run typecheck` passes — evidence attached.
- [x] `npm run lint` passes — evidence attached.
- [x] `npm test` passes — evidence attached.
- [x] `npm run build` passes — evidence attached.
- [x] The manual `curl` of the document and the docs page result is recorded.

## Iron rules

- [x] No unapproved dependency.
- [x] No secret or token in the document or logs.
- [x] Authorization behavior is unchanged.
- [x] No test was weakened.

## Sign-off

- Implementer: orchestrator (2026-12-11)
- Validator: orchestrator — typecheck, lint, test and build passed (2026-12-11)
- Reviewer: orchestrator
- User: pending approval
