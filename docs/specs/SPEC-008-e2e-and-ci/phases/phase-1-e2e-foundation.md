# Phase 1: E2E foundation

**Status:** validated
**Depends on:** none

## Goal

After this phase, one command creates an isolated E2E database, starts the real API and Angular app,
and runs a Chromium journey through sign-in and the workspace list. The foundation is reusable by
later phases; the smoke test proves the wiring, not the product.

## Files

### Create

- `playwright.config.ts` — test directory, base URL, web servers, Chromium project.
- `e2e/env.ts` — shared local-only E2E ports and database URL.
- `e2e/tsconfig.json` — typecheck configuration for the test code.
- `e2e/smoke.spec.ts` — guard redirect, successful sign-in, wrong-password error.
- `backend/scripts/e2e-db.ts` — create, migrate, truncate and seed `worknest_e2e_test`.
- `frontend/proxy.e2e.conf.json` — `/api` proxy from port 4300 to 3100.

### Modify

- `package.json` — `@playwright/test` devDependency; `e2e`, `e2e:db`, `typecheck:e2e` scripts.
- `backend/package.json` — `e2e:db`, `dev:e2e` scripts.
- `frontend/package.json` — `e2e` serve script.
- `backend/tsconfig.json` — include the E2E database script through the existing `scripts/**/*.ts`.
- `.env.example` — document the optional `E2E_DATABASE_URL`.
- `docs/specs/SPEC-008-e2e-and-ci/PROGRESS.md` and this phase file.

### Do not touch

- Application source under `backend/src/` and `frontend/src/`.
- The Prisma schema or migrations.
- `.env`, `.env.production`, or any real credential.

## Requirements

- The database URL defaults to `postgresql://worknest:worknest_dev_only@localhost:5432/worknest_e2e_test?schema=public`
  and can be overridden with `E2E_DATABASE_URL`.
- The setup script refuses a database name that does not end in `_test`.
- The setup script creates the database only if it is missing, applies migrations, truncates app
  tables, and runs the development seed.
- Playwright starts `api` on 3100 and `web` on 4300 with `NODE_ENV=test`, `APP_ORIGIN=http://localhost:4300`
  and the E2E database URL.
- `npm run typecheck` includes the E2E TypeScript.
- The smoke journey uses the seeded `demo@worknest.local` account and does not assume prior data.

## Acceptance criteria

- [x] `npm run e2e:db` creates, migrates, resets and seeds the E2E database.
- [x] The script refuses a URL whose database name does not end in `_test`.
- [x] `npm run e2e` starts both servers and passes the three smoke cases in Chromium.
- [x] `npm run typecheck`, `lint`, `test`, `build` and `format:check` still pass.
- [x] No application source file changed.

## Validation

```text
npm run e2e:db
npm run e2e
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
```

Also inspect `backend/scripts/e2e-db.ts` for the database-name guard and confirm the E2E URL is not
the development URL.

## Notes for the implementer

- Follow the existing script style in `backend/scripts/perf-seed.ts` and the database guard in
  `backend/src/test/db/test-env.ts`.
- Prisma reads `DATABASE_URL` from the process environment before `.env`, so the setup script can
  reuse the normal CLI path.
- Keep the smoke test about wiring: one redirect, one successful login, one failed login. Product
  journeys belong to Phase 2.
