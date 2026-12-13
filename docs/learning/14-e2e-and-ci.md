# 14 — Browser tests, test databases and a CI gate that tells the truth

M12 adds no product feature. It adds a way to prove the product works as a _system_: a real browser
against a real API and a real database, every push.

Three ideas carry the milestone:

1. A unit test can prove a component's logic, but not that a cookie survives a reload.
2. An automated test is only trustworthy if its data is disposable and its failures are attributable.
3. A CI config is a claim until a run is observed; the failures on the way to green are the lesson.

## 1. Why a unit test cannot prove the browser contract

The M10/M11 QA guides left sign-in, guard redirects, cookies and role-dependent UI `NOT RUN` for a
reason. Consider what the existing tests actually exercise:

| Test layer      | Real browser | Real cookie | Real proxy | Real database |
| --------------- | ------------ | ----------- | ---------- | ------------- |
| Angular unit    | no           | no          | no         | no            |
| API + Supertest | no           | synthetic   | no         | optional      |
| Playwright E2E  | yes          | yes         | yes        | yes           |

A sign-in is a chain:

```text
form submit
  → POST /api/auth/login through the Angular proxy
  → Set-Cookie: wn_session=…; HttpOnly; SameSite=Lax
  → browser stores it
  → router redirects to the workspace list
  → a reload calls GET /api/auth/me with the cookie
  → the guard lets the route render
```

A component test can mock every arrow. That proves the component reacts to a user object; it cannot
prove the browser stored an `HttpOnly` cookie, that the dev proxy forwarded it, or that the guard
reads the session after a full page load. Those are exactly the seams that broke in earlier
milestones, so they are the seams this suite owns.

The same reasoning applies to authorization. A UI test can prove the admin form is absent for a
`MEMBER`. Only an API call proves the server also refuses the write:

```ts
// e2e/authorization.spec.ts — the UI check and the API check are both present.
await expect(page.getByRole('button', { name: 'Add member' })).toHaveCount(0);

const response = await request.post(`/api/workspaces/${workspace.id}/members`, {
  data: { email: TEAMMATE.email, role: 'ADMIN' },
});
expect(response.status()).toBe(403);
```

Hiding a button is a UX decision. Refusing the request is the security boundary.

**Check:** name one behaviour in this app that a TestBed component test cannot prove. Why?

## 2. One database per test layer, and a guard that refuses mistakes

The integration suite already truncated every table between tests. Pointing it at the development
database by accident would erase local work with no warning. M12 generalises the existing guard:

```ts
// backend/src/test/db/test-env.ts
export function assertIsTestDatabase(url: string): void {
  const name = new URL(url).pathname.replace(/^\//, '');

  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run database tests against "${name}"…`);
  }
}
```

The browser suite uses a separate database for a different reason: the two suites must not serialise
or poison each other. The names are explicit:

| Suite    | Database            | Who prepares it                      |
| -------- | ------------------- | ------------------------------------ |
| Unit     | none                | —                                    |
| Database | `worknest_test`     | `global-setup.ts` (`migrate deploy`) |
| Browser  | `worknest_e2e_test` | `backend/scripts/e2e-db.ts`          |

`e2e-db.ts` does four things in order: create the database if missing, apply committed migrations,
truncate application tables, and run the development seed. It does **not** use `migrate dev`; replaying
committed migrations from an empty database is also the cheapest proof that the migrations work.

`e2e-server.ts` sets the environment before a dynamic import:

```ts
process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
process.env.PORT = process.env.PORT ?? E2E_API_PORT;
process.env.APP_ORIGIN = process.env.APP_ORIGIN ?? E2E_WEB_URL;
process.env.DATABASE_URL = process.env.DATABASE_URL ?? E2E_DATABASE_URL;

await import('../src/server.js');
```

The dynamic import is not stylistic. `server.ts` reads configuration when the module is evaluated, so
every assignment has to run first. A static import would be hoisted and the API would start with the
development database. This is the same lazy-configuration rule as `getPrismaClient()` in
[02-backend-runtime.md](02-backend-runtime.md).

**Check:** why is `migrate deploy` the right command for a disposable test database, rather than
`migrate dev`?

## 3. Determinism: one worker, one login per role, zero retries

Three settings look like performance choices but are correctness choices:

```ts
// playwright.config.ts
fullyParallel: false,
workers: 1,
retries: 0,
```

- **One worker.** Tests create workspaces, projects and tasks in one shared database. Two workers
  could interleave writes and make a count assertion depend on scheduling.
- **Storage state.** The sign-in limiter allows five attempts per account per 15 minutes. Each role
  signs in once in a `setup` project and saves the cookie; journeys reuse it. A per-test login would
  trip the limiter and produce a `429` that looks like a broken test.
- **No retries.** A retry turns an intermittent defect into a green check. The flake policy is a
  web-first assertion (`await expect(locator).toBeVisible()`), a response wait, or a deterministic
  fixture. A test that needs a sleep is a test that has not described its precondition.

Unique data is the other half. A helper stamps a run id into every name:

```ts
export function uniqueName(prefix: string): string {
  sequence += 1;
  return `${prefix} ${Date.now().toString(36)}-${sequence.toString(36)}`;
}
```

The database is reset before a run, but not between files. A fixed name would collide on the second
run or make a test depend on an earlier test's leftovers.

**Check:** why does `retries: 0` make the suite _more_ honest, not less stable?

## 4. CI is a second environment, and it finds hidden assumptions

The first version of the workflow looked correct and failed on every job at the same step:

```text
PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL.
```

Locally, `prisma.config.ts` loads `backend/.env`. A GitHub runner has no `.env`, and `env('DATABASE_URL')`
is evaluated as soon as the config loads — even for `prisma generate`, which never opens a connection.
The fix is explicit per-job configuration, not a committed `.env`:

- Quality points at an unused `worknest_ci_generate_only` name, so a stray query cannot touch a real
  database.
- The database job uses `worknest_test`.
- The E2E job uses `worknest_e2e_test`, which `e2e-server.ts` prefers over its own default.

The second run found a subtler problem. Database tests and browser E2E passed; Quality failed one
backend test with `expected 401, received 500`. The test sent real login requests:

```text
app.test.ts → POST /api/auth/login → authenticateUser()
  → getPrismaClient() → loadEnv() reads process.env
```

The app factory received an injected `env`, but the login service did not: it used the process-wide
client. Locally Docker answered on `localhost:5432`, the lookup found no user, and the test saw `401`.
On the runner there was no database, the query threw, and the handler returned `500`. The test had
always depended on Docker; nobody noticed because Docker was always running.

The fix was not to relax the assertion. The limiter test moved to
`middleware/rate-limit.test.ts`, where a stub route returns `401` and the limiter's real key logic runs
without PostgreSQL. The real sign-in path stays covered against a real database. Coverage was
preserved and the unit suite became genuinely database-free — confirmed by running it with
`DATABASE_URL` pointed at a closed port.

The third run, `49109754437`, passed all three jobs. That sequence — claim, failure, diagnosis, rerun —
is the actual evidence. A workflow file alone is not.

**Check:** why did the same test pass locally and fail in CI, and why was moving it better than
changing `401` to `expect([401, 500])`?

## 5. What the gate does and does not prove

The green run proves:

- the workflow file is valid and GitHub can execute it;
- format, typecheck, lint, unit tests, database tests, build and Chromium journeys pass on a clean
  `ubuntu-latest` runner;
- the databases can be created, migrated and seeded from committed files;
- a failure would upload the Playwright report and traces.

It does not prove Firefox or WebKit, the production `Secure` cookie over HTTPS, automated
accessibility, visual regression, performance budgets, or the production Docker images. Those remain
`NOT RUN` in [the M12 QA guide](../qa/M12-e2e-and-ci.md), with reasons. Saying so is part of the
result, not a disclaimer.

## 6. Review questions

1. Which of the four test layers would catch a change that adds `Secure` to the development cookie?
   Which would not, and why?
2. Why is `assertIsTestDatabase` a security control as much as a convenience?
3. A new journey wants to sign in as `demo` a fifth time in one run. What breaks, and what are two
   ways to avoid it?
4. The CI quality job sets a deliberately unused `DATABASE_URL`. What could go wrong if it reused
   `worknest_test` instead?
5. A test fails only on CI. List the first three things you would inspect, in order.

The exercises are in [14-exercises.md](14-exercises.md).
