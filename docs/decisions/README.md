# Architecture Decision Records

Record important decisions as numbered Markdown files, for example `0001-package-manager.md`.

## Index

| ADR                                                | Decision                                      |
| -------------------------------------------------- | --------------------------------------------- |
| [0001](0001-monorepo-and-npm-workspaces.md)        | Monorepo and npm workspaces                   |
| [0002](0002-runtime-and-typescript-versions.md)    | Runtime and TypeScript versions               |
| [0003](0003-postgresql-and-prisma-versions.md)     | PostgreSQL and Prisma versions                |
| [0004](0004-branch-per-concern.md)                 | One branch per concern                        |
| [0005](0005-no-hard-deletes.md)                    | Projects are archived, tasks are soft-deleted |
| [0006](0006-user-deactivation.md)                  | Accounts are deactivated, not deleted         |
| [0007](0007-sessions.md)                           | Database-backed opaque session tokens         |
| [0008](0008-workspace-tenancy-and-roles.md)        | Workspace tenancy and role hierarchy          |
| [0009](0009-openapi-generated-from-zod.md)         | OpenAPI document generated from Zod schemas   |
| [0010](0010-production-topology-and-migrations.md) | One-origin topology and one-shot migrations   |
| [0011](0011-request-logging-and-correlation.md)    | Request correlation and one-line logging      |
| [0012](0012-e2e-testing-and-ci.md)                 | Browser E2E tests and a three-job CI pipeline |

Suggested template:

```md
# ADR 0001: <Decision title>

- Status: Proposed | Accepted | Superseded
- Date: YYYY-MM-DD

## Context

What problem or choice prompted this decision?

## Decision

What are we choosing?

## Alternatives considered

What else could work, and why was it not selected?

## Consequences

What benefits, limitations, and follow-up work does this create?
```
