# ADR 0009: OpenAPI document generated from Zod schemas

- Status: Accepted
- Date: 2026-12-11

## Context

By M9 the API had 23 operations across health, auth, workspaces, membership, projects, tasks and the
dashboard. `docs/api-conventions.md` described them by hand. That document is useful for a human but
it is not machine-readable, cannot drive a client generator or an interactive reference, and it has
no mechanical link to the code that actually validates requests.

The request schemas already live in Zod and are the real boundary: a controller calls
`schema.safeParse(req.body)` and a rejection is a 400. The question was therefore not "how do we
write an API description", but "how do we stop the description and the validation from drifting
apart".

Three constraints shaped the answer:

1. The API is pre-1.0 and changes often, so a hand-maintained document would fall behind immediately.
2. The project must not take on a large framework or a code-generation pipeline for documentation.
3. The interactive reference is a development tool, not a product feature, so it must not be exposed
   in production.

## Decision

### Generate the document from the existing Zod schemas

`backend/src/openapi/` builds an OpenAPI 3.1 document at startup from a registry populated with the
same schemas that validate requests:

- `schemas.ts` holds the shared component schemas (pagination, error envelope, public user, workspace,
  member, project, task, dashboard).
- `paths/*.ts` register one entry per operation: method, path, summary, tags, parameters, request
  body and responses.
- `registry.ts` wires the modules together and registers the cookie security scheme, naming the
  cookie from `Env` rather than hard-coding `wn_session`.
- `document.ts` calls `OpenApiGeneratorV31(...).generateDocument(...)` with the info block, the
  relative server `/api`, and the tags.
- `docs-router.ts` serves `GET /api/openapi.json` always and mounts Swagger UI at `/api/docs` only
  when `NODE_ENV !== 'production'`.

The generator is `@asteasolutions/zod-to-openapi@9.1.0`; the UI is `swagger-ui-express@5.0.1`. Both
are pinned exactly, like every other dependency in the workspace.

The registry is created per app instance, not as a module-level singleton, because the cookie name
comes from configuration and tests build apps with different environments.

### Request schemas are reused; response schemas are written by hand

There is no `registry.register(...)` step and no `extendZodWithOpenApi`. The generator can derive a
component directly from a native Zod schema the code already uses, so a request body documented in
the contract is the object that rejects a bad request. Response schemas cannot be reused the same way:
the API returns mapped DTOs (`toPublicUser`, task summaries), not raw Prisma rows, and a schema that
described the row would leak persistence details. Those response components are written next to the
contract and checked by tests.

### A relative server URL

The document declares `servers: [{ url: '/api' }]`. The same JSON therefore works when the API serves
it directly and when it is reached through the Angular dev proxy; no environment-specific host is
baked into the contract.

### Tests guard the contract

`backend/src/openapi/openapi.test.ts` asserts:

- the document is OpenAPI 3.1 and names the configured cookie;
- the emitted operations equal an explicit expected list, both directions;
- query parameters, 201/204/409 responses and the dashboard's five-row cap are present;
- the serialised document contains no `passwordHash`, `sessionToken`, token field or cookie value;
- `/api/openapi.json` is served in production and `/api/docs` is 404 there.

## Alternatives considered

- **Hand-written OpenAPI YAML.** Easiest to begin with and fully independent of the code, but it is a
  second source of truth. It drifts on the first schema change, and nothing fails when it does.
  Rejected because the request schemas already exist and are authoritative.
- **OpenAPI 3.0 instead of 3.1.** Zod 4 emits JSON Schema. OpenAPI 3.0 is not JSON Schema-based and
  would need a translation layer for `null` and other keywords, so the published contract could
  disagree with what actually validates the request. 3.1 aligns with the source.
- **Serve Swagger UI in every environment.** Convenient, but it is a developer tool and adds a large
  script surface to a production host. The JSON remains public because it is a contract, not a
  secret; the UI is gated because it is a tool.
- **Copy the document into a checked-in `openapi.json` during the build.** Reviewable in a diff, but
  it is a generated artifact that must be re-generated or it lies, and it still needs the same tests.
  Generating per process keeps it true with no extra step.
- **Walk the Express router to prove coverage.** Would catch a forgotten operation automatically, but
  Express 5 does not expose mount paths on its internal layers, so the walk would be guesswork.
  Rejected in favour of an explicit expected-operation list plus a manual comparison against the
  route files, recorded in the phase progress.

## Consequences

- **Response schemas are a maintenance cost.** Adding a field to a DTO requires updating its OpenAPI
  component and, ideally, a test assertion. The contract is accurate where it is tested and can lag
  on untested fields; the operation-coverage test limits the damage to field-level detail, not whole
  endpoints.
- **There is no automated drift test.** The expected-operation list is maintained by hand when a route
  is added, and the phase checklist requires a manual route-file comparison. That is weaker than
  deriving coverage from the app, and it is recorded as such rather than implied to be automatic.
- **`swagger-ui-express` is a runtime dependency.** The app imports it at startup, so it is installed
  in every environment even though the route is not mounted in production. The security control is
  the `NODE_ENV` gate, not tree-shaking. Moving it to a dev-only package would require a dynamic
  import and is a candidate for the M11 image work.
- **The contract version is independent of the package version.** `API_VERSION` is `0.1.0` and moves
  only on a breaking change; additive changes do not bump it while the API is pre-1.0.
- **The document is public.** It exposes paths, statuses and schemas, no account data and no secret.
  Tests enforce that. The development UI additionally removes Helmet's CSP because Swagger UI injects
  an inline script; the route does not exist in production, so the exception cannot be reached there.
- New endpoints must register their path in `backend/src/openapi/paths/` and be added to the expected
  list in `openapi.test.ts`. Forgetting the first is caught by the coverage test; forgetting the
  second is caught by review.
