# SPEC-006: OpenAPI documentation and hardening reviews

**Status:** Awaiting approval (2026-12-11)
**Created:** 2026-12-11
**Owner:** orchestrator

## Problem

The API is documented by hand in `docs/api-conventions.md`. That document explains the important
rules, but it is not machine-readable, cannot drive a client or an interactive reference, and can
drift from the Zod schemas that actually validate requests. The brief's next item also asks for a
security review and an accessibility review before the project moves on to deployment.

M10 makes the Zod schemas the single source of truth for an OpenAPI 3.1 document, serves that
document and a development Swagger UI, then records and fixes what the security and accessibility
reviews find.

## Scope

### In scope

- OpenAPI 3.1 document generated from the existing Zod schemas.
- `GET /api/openapi.json` (always available) and a Swagger UI at `/api/docs` (non-production only).
- Request, response, error, parameter, pagination and security-scheme components for every current
  endpoint.
- A test that the document builds and covers exactly the expected operations, and that no secret or
  session field leaks into it.
- A written security review with severity-ranked findings and fixes, plus tests for the fixes.
- A written accessibility review against WCAG 2.2 AA for the implemented screens, with fixes and
  tests for the code-level issues.
- Docs, ADR 0009, learning note 12, and an M10 QA guide.

### Out of scope

- Deployment, container images, production logging/shipping and performance checks — these move to
  M11.
- A generated TypeScript client or a contract-testing tool.
- Changing the API shape. The document describes the current contract; it does not redesign it.
- Browser-based accessibility automation (axe/Playwright). The review is code-level plus a manual
  checklist, and browser cases stay `NOT RUN` for the user.
- Full WCAG conformance certification. This is a scoped review, not an audit by a third party.

## Iron rules

1. The Zod schemas stay the source of truth for requests. The OpenAPI document must not describe a
   request the server would reject differently.
2. The document contains no cookie values, tokens, password hashes or real user data.
3. `/api/docs` is never mounted when `NODE_ENV === 'production'`; `/api/openapi.json` may be public.
4. The document's paths are the real paths minus the `/api` mount. The security scheme names the
   cookie from configuration, not a hard-coded guess.
5. Security findings are reported with severity and impact even when the fix is deferred. No finding
   is silently dropped.
6. Accessibility fixes must not remove labels, headings or keyboard access to make a test pass.
7. No API behavior change without a test. No dependency beyond the two approved OpenAPI packages.
8. No deployment work in this spec.

## Phases

| Phase | Goal                                                   | Files                                                                          | Status            |
| ----- | ------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------- |
| 1     | OpenAPI foundation, health and auth operations         | `backend/src/openapi/*`, `backend/src/routes/index.ts`, `backend/package.json` | awaiting_approval |
| 2     | Document workspaces, projects, tasks and the dashboard | `backend/src/openapi/paths/*`, `backend/src/openapi/schemas.ts`                | awaiting_approval |
| 3     | Security review and fixes                              | `docs/reviews/security-M10.md`, targeted code and tests                        | awaiting_approval |
| 4     | Accessibility review and fixes                         | `docs/reviews/accessibility-M10.md`, targeted frontend code and specs          | awaiting_approval |
| 5     | Docs, ADR, learning note 12 and the M10 QA guide       | `docs/`                                                                        | awaiting_approval |

## Validation

Every command in the orchestration skill's "Validation commands" list, in that order. Add:

```text
npm run test:db -w backend
GET /api/openapi.json returns a valid 3.1 document
GET /api/docs renders in development and is 404 in production mode
npm audit --omit=dev (recorded, not auto-fixed)
```

## Decisions and open questions

- **Generate from Zod instead of hand-writing YAML.** Hand-written YAML is simpler to start and
  drifts immediately; the schemas already encode the rules. The cost is response schemas that must be
  written alongside the DTOs, which this spec accepts and tests.
- **OpenAPI 3.1, not 3.0.** Zod 4 emits JSON Schema, and 3.1 is JSON Schema-based. A 3.0 generator
  would need nullable translation that no longer matches the source.
- **Swagger UI in non-production only.** Interactive docs are a development tool. The JSON stays
  available because it is a contract, not a secret. `swagger-ui-express` is a runtime dependency
  because the app imports it at startup; gating the route is the security control, not tree-shaking.
- **No router-walking drift test.** Express 5 does not expose mount paths on its internal layers, so
  a stack walk would be brittle. The test asserts an explicit operation list; the phase checklist
  requires a manual comparison against the route files.
- **Reviews are scoped, not certified.** The security review follows `auth-security-review` and the
  accessibility review follows WCAG 2.2 AA checks that code can prove. Browser and assistive-tech
  checks are listed as `NOT RUN` cases in the QA guide.
