# API Conventions

These rules are enforced by the running API in `backend/`. Update this document when behavior
changes.

## Base path

All endpoints live under `/api`.

## Success responses

Wrap the payload in `data`:

```json
{
  "data": {
    "status": "ok",
    "uptimeSeconds": 12,
    "timestamp": "2026-10-29T13:03:30.720Z"
  }
}
```

List endpoints will add a sibling `meta` object for pagination. Empty results return an empty
array, not a 404.

## Error responses

Every error uses the same shape:

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "No route matches GET /api/nope."
  }
}
```

- `code` is a stable, machine-readable identifier.
- `message` is safe to show to a user and never contains stack traces or internal details.
- `details` is optional and appears only when it helps the client correct the request (for example
  validation issues).

Implemented codes: `NOT_FOUND`, `INVALID_REQUEST`, `INTERNAL_ERROR`, `UNAUTHENTICATED`,
`INVALID_CREDENTIALS`, `RATE_LIMITED`, `FORBIDDEN`, `WORKSPACE_NOT_FOUND`, `SLUG_TAKEN`,
`USER_NOT_FOUND`, `MEMBER_NOT_FOUND`, `ALREADY_MEMBER`, `LAST_OWNER`, `PROJECT_NOT_FOUND`.

## Authentication

Sign-in is a cookie session, not a bearer token. `POST /api/auth/login` sets an `HttpOnly` cookie
(`wn_session` by default) and every protected request must carry it. Clients never read or store the
token themselves; a browser attaches the cookie automatically, and a non-browser client has to
preserve it between requests.

- A missing, unknown or expired session is **401** with code `UNAUTHENTICATED`.
- A failed sign-in is **401** with code `INVALID_CREDENTIALS`. The message is identical for an unknown
  email, a wrong password and a deactivated account, so the endpoint cannot be used to discover which
  accounts exist.
- **403** means "authenticated but not allowed" and is reserved for authorization rules on specific
  resources. It is not used for a missing session.
- The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production. See
  [ADR 0007](decisions/0007-sessions.md).
- Sign-in is rate limited to 5 attempts per address and email, and 20 per address, per 15-minute
  window. Blocked requests return **429** with code `RATE_LIMITED`.

## Workspace authorization

Workspace routes require a session and then resolve the caller's `Membership` row. There is no
client-supplied role or trusted `workspaceId`: the server looks the membership up on every request.

- A missing, unknown or expired session is **401** `UNAUTHENTICATED`.
- A signed-in caller who is not a member gets **404** `WORKSPACE_NOT_FOUND`, deliberately not 403: a
  403 would confirm the workspace exists and let an outsider probe ids.
- **403** `FORBIDDEN` means the caller is a member whose role is too low for the action. It is
  returned by the route's minimum-role gate (for example a `MEMBER` calling the add-member endpoint,
  which requires `ADMIN`) and by the service's grant and manage rules (for example an `ADMIN` trying
  to grant `ADMIN` or `OWNER`).
- The permission matrix per role lives in [permissions.md](permissions.md).

## Implemented endpoints

### `GET /api/health`

Liveness probe. It touches no dependencies, so a failure means the process itself is unhealthy
rather than a downstream service being down.

- **200** — `{ data: { status, uptimeSeconds, timestamp } }`
- No authentication required.

### `POST /api/auth/login`

Exchanges email and password for a session cookie.

```json
{ "email": "demo@worknest.local", "password": "worknest-demo" }
```

- **200** — `{ data: { user: { id, email, displayName, createdAt } } }` and a `Set-Cookie` header.
  The response body never contains the session token.
- **400** `INVALID_REQUEST` — body fails validation.
- **401** `INVALID_CREDENTIALS` — email, password or account state did not match.
- **429** `RATE_LIMITED` — too many attempts. The limit applies to failures and successes alike.
- Emails are trimmed and lower-cased before lookup, so `Alice@Example.com` and `alice@example.com`
  are the same account.

### `GET /api/auth/me`

Returns the signed-in user. This is how the app answers "am I still signed in?" on startup, because
JavaScript cannot read the session cookie.

- **200** — `{ data: { user: { id, email, displayName, createdAt } } }`
- **401** `UNAUTHENTICATED` — no cookie, unknown token, expired session or deactivated account.

### `POST /api/auth/logout`

Revokes the current session and clears the cookie.

- **204** — no body. The cookie is cleared even when there was no valid session.
- Public and idempotent on purpose: a client whose session already expired must still be able to
  sign out.

### `GET /api/workspaces`

Lists the signed-in user's workspaces, newest first. The membership table is the tenant boundary, so
a workspace the caller does not belong to cannot appear.

- **200** — `{ data: { workspaces: [{ id, name, slug, role, memberCount, createdAt }] } }`
- **401** `UNAUTHENTICATED` — no session.

### `POST /api/workspaces`

Creates a workspace and makes the caller its `OWNER` in the same transaction.

```json
{ "name": "Design team" }
```

- **201** — `{ data: { workspace: { id, name, slug, role, memberCount, createdAt } } }`. `role` is
  `OWNER` and `memberCount` is 1.
- **400** `INVALID_REQUEST` — name is not 2-80 characters after trimming.
- **401** `UNAUTHENTICATED` — no session.
- **409** `SLUG_TAKEN` — a unique slug could not be generated in five attempts.

### `GET /api/workspaces/:workspaceId`

Returns one workspace to a member. `role` is the caller's role in that workspace.

- **200** — `{ data: { workspace: { id, name, slug, role, memberCount, createdAt } } }`
- **400** `INVALID_REQUEST` — `workspaceId` is not a UUID.
- **401** `UNAUTHENTICATED` — no session.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.

### `GET /api/workspaces/:workspaceId/members`

Lists the members of a workspace. Ordered by role rank (`OWNER`, `ADMIN`, `MEMBER`) and then by join
date ascending.

- **200** — `{ data: { members: [{ userId, email, displayName, role, joinedAt }] } }`
- **400** `INVALID_REQUEST` — `workspaceId` is not a UUID.
- **401** `UNAUTHENTICATED` — no session.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.

### `POST /api/workspaces/:workspaceId/members`

Adds an existing, active account to the workspace. `role` is optional and defaults to `MEMBER`; the
email is trimmed and lower-cased before lookup.

```json
{ "email": "sam@example.com", "role": "MEMBER" }
```

- **201** — `{ data: { member: { userId, email, displayName, role, joinedAt } } }`
- **400** `INVALID_REQUEST` — malformed email, unknown role, or malformed `workspaceId`.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is a `MEMBER` (the route requires `ADMIN`), or an `ADMIN` is
  trying to grant `ADMIN` or `OWNER`. The grant rule is checked before the user lookup, so a caller
  cannot learn whether an email exists by asking for a role they may not grant.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.
- **404** `USER_NOT_FOUND` — no active account matches the email. Unknown and deactivated accounts
  answer the same way, so the endpoint cannot reveal account state.
- **409** `ALREADY_MEMBER` — the account already belongs to the workspace. This also covers a
  concurrent double-add, which the unique `(workspaceId, userId)` key rejects.

### `PATCH /api/workspaces/:workspaceId/members/:userId`

Changes one member's role. A user may never change their own role.

```json
{ "role": "ADMIN" }
```

- **200** — `{ data: { member: { userId, email, displayName, role, joinedAt } } }`
- **400** `INVALID_REQUEST` — malformed `workspaceId` or `userId`, or an unknown role.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is changing their own role, the target's current role is at or
  above the caller's rank, or the caller cannot grant the requested role.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.
- **404** `MEMBER_NOT_FOUND` — the target user has no membership in the workspace.
- **409** `LAST_OWNER` — the change would leave the workspace without an owner. This is reserved for
  a future ownership-transfer flow: under the current strict hierarchy, owner demotions are already
  refused with `403`.

### `DELETE /api/workspaces/:workspaceId/members/:userId`

Removes a membership. A member may remove themselves (leave), subject to the last-owner rule.

- **204** — no body.
- **400** `INVALID_REQUEST` — malformed `workspaceId` or `userId`.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is removing somebody at or above their own role.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.
- **404** `MEMBER_NOT_FOUND` — the target user has no membership in the workspace.
- **409** `LAST_OWNER` — leaving would leave the workspace without an owner.

### `GET /api/workspaces/:workspaceId/projects`

Lists projects in a workspace. `status` is `active` (default), `archived` or `all`. Results are
ordered by `createdAt` descending and capped at 100; pagination is deferred until the UI needs it.

- **200** — `{ data: { projects: [{ id, name, description, status, archivedAt, createdAt, updatedAt }] } }`
- **400** `INVALID_REQUEST` — malformed `workspaceId` or an unknown `status` value.
- **401** `UNAUTHENTICATED` — no session.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.

### `POST /api/workspaces/:workspaceId/projects`

Creates a project. Requires `ADMIN` or `OWNER`.

```json
{ "name": "Website redesign", "description": "Q1 launch" }
```

- **201** — `{ data: { project: { id, name, description, status, archivedAt, createdAt, updatedAt } } }`
- **400** `INVALID_REQUEST` — name is not 2-80 characters after trimming, description exceeds 500, or
  an id is malformed.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is a `MEMBER`.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.

### `GET /api/workspaces/:workspaceId/projects/:projectId`

Returns one project. Requires `MEMBER`.

- **200** — `{ data: { project: { id, name, description, status, archivedAt, createdAt, updatedAt } } }`
- **400** `INVALID_REQUEST` — malformed `workspaceId` or `projectId`.
- **401** `UNAUTHENTICATED` — no session.
- **404** `WORKSPACE_NOT_FOUND` — no such workspace, or the caller is not a member.
- **404** `PROJECT_NOT_FOUND` — no such project in this workspace.

### `PATCH /api/workspaces/:workspaceId/projects/:projectId`

Updates the name and/or description. Requires `ADMIN` or `OWNER`. An explicit `null` description
clears it; an omitted field is left unchanged.

```json
{ "name": "Website redesign v2", "description": null }
```

- **200** — the updated project.
- **400** `INVALID_REQUEST` — an empty body, an invalid name or description, or a malformed id.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is a `MEMBER`.
- **404** `WORKSPACE_NOT_FOUND` / `PROJECT_NOT_FOUND` — as above.

### `POST /api/workspaces/:workspaceId/projects/:projectId/archive`

Archives a project and sets `archivedAt`. Requires `ADMIN` or `OWNER`. Archiving an archived project
is idempotent and keeps the original timestamp.

- **200** — the archived project.
- **400** `INVALID_REQUEST` — malformed id.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is a `MEMBER`.
- **404** `WORKSPACE_NOT_FOUND` / `PROJECT_NOT_FOUND` — as above.

### `POST /api/workspaces/:workspaceId/projects/:projectId/restore`

Returns an archived project to the active list and clears `archivedAt`. Requires `ADMIN` or `OWNER`.
Restoring an active project is idempotent.

- **200** — the restored project.
- **400** `INVALID_REQUEST` — malformed id.
- **401** `UNAUTHENTICATED` — no session.
- **403** `FORBIDDEN` — the caller is a `MEMBER`.
- **404** `WORKSPACE_NOT_FOUND` / `PROJECT_NOT_FOUND` — as above.

## Rules for new endpoints

- Use nouns for resource paths and HTTP methods for operations.
- Validate body, route parameters, and query parameters at the boundary.
- Return appropriate status codes; do not leak internal persistence details.
- Enforce authentication and authorization on the server for protected resources.
- Paginate lists that may grow, with a stable sort order and documented parameters.
- Test success, validation failure, not-found, unauthenticated, and forbidden cases.
- Document stable endpoints with OpenAPI once the API shape settles.
