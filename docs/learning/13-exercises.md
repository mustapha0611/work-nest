# 13 — Exercises

These follow [13-deployment-and-observability.md](13-deployment-and-observability.md). Work in a
scratch branch and undo the experiments afterwards. Nothing here is a required feature.

## 1. Follow one id end to end

With the development API running:

```powershell
$r = Invoke-WebRequest http://localhost:3000/api/workspaces -SkipHttpErrorCheck
$r.Headers['X-Request-Id']
```

You are not signed in, so the response is `401`. Now find the matching line:

- In the terminal running `npm run dev:backend`, locate `request.completed` with that id.
- What are `status`, `path`, `durationMs` and `ip`?
- Is `userId` present? Why or why not?
- Does the id appear on the `401` response _and_ the completion line?

Then send a client-supplied header:

```powershell
$r = Invoke-WebRequest http://localhost:3000/api/workspaces -Headers @{ 'X-Request-Id' = 'client-request-1234' } -SkipHttpErrorCheck
$r.Headers['X-Request-Id']
```

Explain why it is not `client-request-1234`.

## 2. Break the proxy trust on purpose

Start the API twice, once with each setting (use a different `PORT`):

```powershell
$env:TRUST_PROXY = 'true'
npm run dev:backend
```

- What happens at startup, and which variable does the message name?
- Why is `true` more dangerous than leaving the setting empty?

Now use `TRUST_PROXY=1` and send a request with `X-Forwarded-For: 198.51.100.7, 203.0.113.9`.
Find the `ip` field. Which address won, and why is it the last one rather than the first?

## 3. Compare the two images

Build both targets if they are not already present:

```powershell
docker build --target runtime -f backend/Dockerfile -t worknest-api:ex-runtime .
docker build --target migrator -f backend/Dockerfile -t worknest-api:ex-migrator .
```

Inspect the same paths in each:

```powershell
docker run --rm worknest-api:ex-runtime node -e "const fs=require('node:fs'); for (const p of ['prisma','@prisma/config','effect','@prisma/client']) console.log(p, fs.existsSync('/app/node_modules/'+p))"
docker run --rm worknest-api:ex-migrator node -e "const fs=require('node:fs'); for (const p of ['prisma','@prisma/config','effect','@prisma/client']) console.log(p, fs.existsSync('/app/node_modules/'+p))"
```

- Which packages differ, and which stage needs them?
- Why is it acceptable for the migrator to contain a vulnerable package that the runtime does not?
- What would make that acceptability wrong?

## 4. Make the baseline bigger

In `backend/scripts/perf-seed.ts`, raise `TASKS_PER_ACTIVE_PROJECT` from `104` to `500` on a scratch
branch and reseed.

```powershell
npm run perf:seed -w backend
npm run perf:load -w backend -- --duration 10 --concurrency 10
```

- Did p50/p95 move more on the task list or the dashboard?
- Re-run `EXPLAIN (ANALYZE, BUFFERS)` for the task list. Did the plan change, or only the row counts?
- At what dataset size would you now justify an index? Write the number and the query.

Restore the original constant and reseed before finishing. The seed prints the same counts every time
for a reason.

## 5. Read a plan and argue with the planner

Run the task-list plan again:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM "Task"
WHERE "projectId" = '<id>' AND "deletedAt" IS NULL
ORDER BY "id" DESC LIMIT 21;
```

- Which index is used, and how many rows are filtered out?
- Why is a sequential scan _not_ chosen for a 1,000-row table?
- Try `SET LOCAL enable_indexscan = off;` in a transaction and compare. Why is the disabled plan worse?
- Write one sentence explaining the trade-off to a teammate without using the word "index" twice.

## 6. Find the client bottleneck

Run the load test at two settings:

```powershell
npm run perf:load -w backend -- --duration 10 --concurrency 10
npm run perf:load -w backend -- --duration 10 --concurrency 100
```

- Did throughput rise, flatten or fall?
- What happened to p95 and max?
- Which endpoint dominates the error/latency budget at the higher setting?
- Is the result a server limit or a client limit? What observation would separate the two?

## 7. Try to leak a secret into the log

In a scratch branch, add one line to a controller:

```ts
logger.info('debug', { email: 'a@example.com', nested: { token: 'abc' } });
```

- What appears in the output?
- Does redaction replace both values, or only one? Why?
- Now log `{ search: 'my private query' }`. Is it redacted? Why is that the wrong way to protect it?
- Remove the line. Redaction is a safety net, not permission.

## 8. Write the TLS case the guide cannot run

Open [`docs/qa/M11-deployment-observability.md`](../qa/M11-deployment-observability.md) and find the
sign-in case marked `NOT RUN`.

Write the exact steps a tester would follow on a host with a trusted certificate:

- what `APP_ORIGIN` must be;
- how to confirm the cookie is `Secure`, `HttpOnly` and `SameSite=Lax` in the browser;
- what a successful sign-in and reload should show;
- what would indicate the cookie was dropped or sent over plaintext.

Do not run it locally. The point is to leave a case someone else can execute, not to turn a SKIP into
a PASS by wishing.
