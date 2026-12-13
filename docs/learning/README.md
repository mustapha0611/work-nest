# Learning Notes

These notes explain **why** the code looks the way it does. They are written for a frontend
developer moving into full-stack work, so they translate backend concepts into ideas you already
use in Angular.

They are not API documentation. For the current system shape, read
[Architecture](../architecture.md) and [API conventions](../api-conventions.md).

## How to use them

1. Read the note that matches the milestone you just finished.
2. Run the exercises that accompany that note (for example [07-exercises.md](07-exercises.md)).
3. Answer the understanding questions in your own words before starting the next milestone.
4. When code and notes disagree, the code wins — and the note should be fixed in the same change.

## Index

| Note                                                                     | Covers                                                                       |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [01-request-lifecycle.md](01-request-lifecycle.md)                       | What happens between a click and a JSON response; Express middleware order   |
| [02-backend-runtime.md](02-backend-runtime.md)                           | Node process model, ESM, TypeScript build split, config, errors, shutdown    |
| [03-security-basics.md](03-security-basics.md)                           | Helmet, CORS versus same-origin, the dev proxy, what must never be logged    |
| [04-frontend-notes.md](04-frontend-notes.md)                             | Zoneless change detection, signal state machines, service boundaries         |
| [05-tooling-and-decisions.md](05-tooling-and-decisions.md)               | npm workspaces, two TypeScript versions, lint configs, accepted trade-offs   |
| [06-exercises.md](06-exercises.md)                                       | Reversible experiments and review questions                                  |
| [07-workspaces-and-authorization.md](07-workspaces-and-authorization.md) | Tenancy, 404 versus 403, server-side role rules, last-owner invariant        |
| [07-exercises.md](07-exercises.md)                                       | Membership experiments: probe access, break ordering, test the last owner    |
| [08-projects-and-lifecycle.md](08-projects-and-lifecycle.md)             | Child resources, scope-first queries, archive versus delete, filters         |
| [08-exercises.md](08-exercises.md)                                       | Project experiments: cross-tenant probes, role gates, idempotent lifecycle   |
| [09-tasks-and-soft-delete.md](09-tasks-and-soft-delete.md)               | Two-level scope, soft delete, assignee validation, calendar dates            |
| [09-exercises.md](09-exercises.md)                                       | Task experiments: cross-project probes, soft delete, archived projects       |
| [10-search-and-cursor-pagination.md](10-search-and-cursor-pagination.md) | Keyset cursors, `limit + 1`, `ILIKE` search, debounce and Load more          |
| [10-exercises.md](10-exercises.md)                                       | Pagination experiments: drift, scope, debounce, loaded-window limits         |
| [11-dashboard-aggregation.md](11-dashboard-aggregation.md)               | Scoped counts, one snapshot, archived/deleted exclusions, UTC overdue        |
| [11-exercises.md](11-exercises.md)                                       | Dashboard experiments: scope, timezones, `groupBy`, transactions, a11y       |
| [12-openapi-and-reviews.md](12-openapi-and-reviews.md)                   | Schema-first contracts, OpenAPI components, security schemes, scoped reviews |
| [12-exercises.md](12-exercises.md)                                       | Contract experiments: coverage, schema drift, review findings, keyboard QA   |
| [13-deployment-and-observability.md](13-deployment-and-observability.md) | One-origin topology, pruned images, request ids, logging, measured baseline  |
| [13-exercises.md](13-exercises.md)                                       | Deployment experiments: trace an id, break trust, compare images, scale data |
| [14-e2e-and-ci.md](14-e2e-and-ci.md)                                     | Browser seams, disposable databases, deterministic runs, CI evidence         |
| [14-exercises.md](14-exercises.md)                                       | Test experiments: fail a journey, trip the guard, count sign-ins, read CI    |

## Code example style

**Balanced.** Notes are written after a milestone is implemented and verified, and examples follow
these rules:

- Annotated snippets for every non-obvious decision: types, ordering, library choice, error paths.
- Straightforward code is linked by file path instead of pasted.
- Where it helps, show the naive version, what breaks, then the corrected version.
- Include a test snippet when it encodes behaviour that is easy to regress.
- Show commands with their expected output so verification is reproducible.
- No whole-file dumps. The repository is the source of truth for complete code.

## Scope

M11 (deployment topology, observability and performance baseline) as of 2026-12-12. M12 adds browser
end-to-end tests and the GitHub Actions gate. Notes are added per milestone rather than written up
front; anything not yet implemented is described as a gap, not as a feature.
