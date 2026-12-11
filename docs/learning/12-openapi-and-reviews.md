# 12 — Schema-first contracts, OpenAPI and scoped reviews

M10 does two things that look unrelated: it publishes a machine-readable API contract, and it records
a security review and an accessibility review. They belong together because both are about a claim
that is easy to make and hard to prove: "this system is safe to use". A contract states what the API
accepts; a review states what was actually checked. Neither is worth much if it is written from
memory instead of from the running code.

This note explains the contract first, then how the two reviews were scoped.

## What "schema-first" means here

You already use schemas on the frontend: a reactive form has validators, and a typed model describes
the response. On the backend the same idea is load-bearing rather than a convenience:

```ts
const parsed = createProjectSchema.safeParse(req.body);
if (!parsed.success) {
  throw new HttpError(400, 'INVALID_REQUEST', 'The request body is invalid.', parsed.error.issues);
}
```

`createProjectSchema` is the boundary. No request reaches the service unless it passes. That makes it
the only honest description of what the endpoint accepts. If the OpenAPI document were written
separately, it would be a second opinion that nobody executes.

M10 therefore reuses the same schema in two places:

- the controller, which rejects bad input;
- the registry, which publishes the contract.

```ts
registry.registerPath({
  method: 'post',
  path: '/workspaces/{workspaceId}/projects',
  request: { body: { content: { 'application/json': { schema: createProjectSchema } } } },
  // ...
});
```

One object, two consumers. If the rule changes, the contract changes with it. That is the whole
argument for generating rather than hand-writing.

### Request schemas versus response schemas

A request body can be reused directly. A response cannot, and it is worth understanding why.

Prisma returns a `Project` row with every column, including ones the API never exposes. The API maps
that row to a DTO first. If the OpenAPI response schema described the row, it would advertise fields
the endpoint does not send, and a client generator would build against a lie. So response components
are written by hand in `backend/src/openapi/schemas.ts`, next to the DTO shape they describe, and a
test checks the contract for the things that matter most (no `passwordHash`, no token, no cookie).

**The trade-off:** request schemas stay automatically correct; response schemas are a maintenance
cost. The contract is only as good as the tests that pin it. That is stated in the ADR rather than
hidden.

## How the document is assembled

OpenAPI documents are made of reusable **components** and **operations** that reference them. The
registry mirrors that split:

```text
constants.ts     tag and security-scheme names, so they cannot typo apart
responses.ts     shared error and success envelopes (Error, ValidationError, ...)
schemas.ts       component schemas: PublicUser, Workspace, Member, Project, Task, Dashboard
paths/health.ts  one operation: GET /health
paths/auth.ts    login, logout, me
paths/*.ts       the rest
registry.ts      builds the registry, registers the cookie scheme
document.ts      generates the final object with info, servers and tags
docs-router.ts   serves /openapi.json and, outside production, /api/docs
```

`paths/*.ts` are plain functions that call `registry.registerPath(...)`. They are registration, not
routing: the Express routers in `modules/` are still the only thing that serves traffic. The contract
describes them; it does not replace them.

### Why the security scheme names the cookie from configuration

The session is an opaque cookie, so in OpenAPI terms it is an API key carried in a cookie:

```ts
registry.registerComponent('securitySchemes', SESSION_SECURITY_SCHEME, {
  type: 'apiKey',
  in: 'cookie',
  name: env.SESSION_COOKIE_NAME,
});
```

`env.SESSION_COOKIE_NAME` is the same value the login handler sets and `requireAuth` reads. Hard-coding
`wn_session` would be correct until the day someone configures a different name, at which point the
document would quietly describe the wrong header. Naming it from configuration keeps the document
honest, and the registry is built per app instance so tests with different environments do not leak
one cookie name into another.

`security: [{ sessionCookie: [] }]` on an operation means "this needs the scheme". The generator emits
it, and Swagger UI uses it to send the cookie after you sign in. Public operations (`/health`,
`/auth/login`, `/auth/logout`) carry no security requirement.

## Why `/api/docs` is gated but `/api/openapi.json` is not

The JSON is a **contract**. A client needs it in every environment, it contains no account data, and
hiding it would add friction without adding security: anyone can infer the routes from the running
API. It is served always.

Swagger UI is a **tool**. It loads a large third-party script bundle and, because Helmet's CSP forbids
the inline script it needs, the docs route removes the `Content-Security-Policy` header. That is a
reasonable exception for a developer page and a bad default for a production host. So the route is not
mounted at all when `NODE_ENV === 'production'`:

```ts
if (env.NODE_ENV !== 'production') {
  router.use('/docs', allowSwaggerUiScripts, ...swaggerUi.serve, swaggerUi.setup(document));
}
```

The security control is the `if`, not a hidden link. `openapi.test.ts` builds a production app and
asserts `/api/docs/` is 404, which is the only way to know the branch actually works.

## Proving coverage without walking the router

A test that walks Express's router stack and compares it with the document would catch a forgotten
operation automatically. Express 5 does not expose mount paths on its internal layers, so that walk
would be brittle guesswork. M10 uses an explicit list instead:

```ts
const EXPECTED_OPERATIONS = [
  'GET /health',
  'POST /auth/login',
  // ... all 23
];
```

The test compares the list with the document in both directions, so a missing operation and a stray
one both fail. What it cannot catch is a route that exists in Express and is missing from **both** the
document and the list. That is why the phase checklist also requires a manual comparison against the
route files, and why the ADR calls it a known weakness rather than an automated guarantee.

**Lesson:** a test is only as strong as its oracle. When deriving the oracle is expensive, say so and
add a human check; do not pretend the test proves more than it does.

## How the reviews were scoped

"The app is secure" and "the app is accessible" are not testable statements. Both reviews start by
turning them into bounded questions.

### Security review

The security review follows `.opencode/skills/auth-security-review`. It defines the assets (passwords,
session tokens, workspace data, configuration), the actors (anonymous, authenticated, member, admin,
owner, outsider) and the trust boundaries (browser → API, proxy → API, API → database, operator →
process). Then it checks each control against evidence, not intent:

- `backend/src/lib/password.ts` for the hash algorithm and cost;
- `auth.db.test.ts` for uniform 401s and expiry;
- `workspace-access.ts` and `project-access.ts` for tenancy;
- `app.ts` for headers, CORS and body limits.

Every finding is recorded with a severity and a status. "Fixed" links to a test. "Deferred" names the
trigger that would make it urgent. A finding is never deleted because it is inconvenient.

### Accessibility review

The accessibility review is code-level against WCAG 2.2 AA. It can prove things like document titles,
heading order, labels, `aria-describedby`, live regions and computed colour contrast. It cannot prove
that a screen reader announces a page the way a person expects, or that a layout reflows at 320 px.
Those cases are marked `NOT RUN` in the QA guide, not guessed at.

Two distinctions matter:

- **Fixed** means the code changed and a test asserts the new markup.
- **NOT RUN** means the check needs a browser, a screen reader or a person, and nobody ran it.

"The CSS says it should reflow" is not a pass. It is a reasoned expectation, and it is labelled one.

## What this milestone changed in the product

The reviews were not write-only. They produced three security fixes and three accessibility fixes,
each with a test:

| Finding                                    | Fix                                                  |
| ------------------------------------------ | ---------------------------------------------------- |
| Production could boot on dev defaults      | `loadEnv` refuses an http origin or default database |
| API responses had no cache directive       | `/api` sends `Cache-Control: no-store`               |
| Oversized body became a 500                | error handler maps 413 to `PAYLOAD_TOO_LARGE`        |
| Every SPA route shared one title           | route `title` declarations plus `app.routes.spec.ts` |
| Confirmations and empty states were silent | `role="status"` on the inserted text                 |
| Task count changed silently                | `role="status" aria-atomic="true"` on the count      |

That is the useful shape of a review outcome: a small number of concrete changes, each verifiable,
plus an explicit list of what was deliberately left for later.

## Cost and limits

- Generating the document adds one dependency pair and a startup cost measured in milliseconds. The
  payoff is a contract that cannot silently disagree with request validation.
- Response schemas are hand-written; field-level drift is possible where no test pins it.
- Coverage is an explicit list, not a router walk. Adding an endpoint means updating two places.
- `swagger-ui-express` is installed in production even though the route is not mounted. The M11 image
  work should confirm the CLI and dev-only packages are absent from the runtime image.
- The reviews are scoped, not certified. No penetration test, no screen-reader session, no browser
  automation.

Next: [12-exercises.md](12-exercises.md).
