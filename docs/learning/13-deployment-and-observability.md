# 13 — Production topology, correlation ids and a measured baseline

M11 is the first milestone that is mostly about **running** the system rather than adding a feature.
It answers three questions that a feature-only view hides:

- Where do the pieces run, and what can reach what?
- When something goes wrong, how do I follow one request through the pieces?
- Is it fast enough, and how would I know if it stopped being fast?

The code is small. The value is in the reasoning and in the checks that turn a claim into evidence.

## 1. One origin is a security decision, not a folder layout

Since M4 the session is an `HttpOnly` cookie with `SameSite=Lax`, and the CSRF defence depends on the
API being same-origin with the Angular app ([ADR 0007](../decisions/0007-sessions.md)). In development that is true
because Angular's dev server proxies `/api` to Node.

A production deployment has to preserve that property. The shape chosen in M11 is:

```text
browser ──▶ nginx (static files + /api proxy) ──▶ Node API ──▶ PostgreSQL
```

The browser only ever sees nginx. `/api` is proxied unchanged, so:

- the cookie is first-party;
- `SameSite=Lax` still blocks cross-site POSTs;
- CORS stays narrow because there is no second origin to allow;
- `APP_ORIGIN` is the public origin, not the API container's address.

If the API were published on its own port or hostname, the cookie would become cross-site, `Lax`
would stop protecting mutations, and a CSRF token would become necessary. That is why "just expose
the API as well" is not a neutral deployment choice.

**Check:** why is `Access-Control-Allow-Origin` not the main defence here? Because the browser is not
making a cross-origin request at all. Same-origin plus `SameSite` is the defence; CORS is a secondary
allowlist.

## 2. Build-time dependencies are not runtime dependencies

The M10 review found that `npm ci --omit=dev` still installed the Prisma CLI, because Prisma declares
it as an optional peer and npm classifies the chain as `devOptional`. Running the CLI in the API
container would add a vulnerability that no request can reach but that still ships.

The fix is a multi-stage image:

```text
base     install the workspace
build    compile TypeScript
prod-deps prune --omit=dev --omit=peer --omit=optional
runtime  copy pruned node_modules + compiled dist   ← serves traffic
migrator copy full dependencies                     ← runs migrations, exits
```

The important lesson is not the exact flags. It is that **"is it in `package.json`?" is not the same
question as "is it in the image?"**. The audit runs inside the built image:

```text
docker run --rm worknest-api:check node -e "…check /app/node_modules…"
```

`@prisma/client` is present because the generated client is a real runtime dependency. `prisma`,
`@prisma/config`, `effect` and `typescript` are absent. The migration image keeps the CLI because a
migration is a build/deploy step, not a request handler.

**Check:** why not run `prisma migrate deploy` from the API entrypoint? Every replica would race, a
failed migration would take down traffic instead of failing before it, and the runtime image would
need the CLI again.

## 3. A request id is a join key

Logs are a stream. A user report is one event. The request id is the key that turns a stream into a
lookup.

```text
middleware/request-logger.ts
  ├─ choose id (ignore client value unless a proxy is trusted)
  ├─ res.setHeader('X-Request-Id', id)
  └─ on 'finish': logger.info('request.completed', { requestId, method, path, status, … })
```

Three design points matter more than the code:

1. **Set the id before routing.** A validation error, a 404 and a 500 all need the same id.
2. **Use `finish`, not `next()`.** At that point the status is known and `req.user` exists, so the
   line can include `userId` without the middleware knowing anything about auth.
3. **Do not log the query string.** It can contain a search term. The path identifies the handler;
   the query does not need to be on disk.

`X-Request-Id` is returned to the caller, so the id can travel from a screenshot to a log search.

### Trust and spoofing

Without a proxy, a client-supplied `X-Request-Id` is ignored. Behind nginx, the proxy overwrites the
header with `$request_id`, and the API accepts a well-formed value so both logs agree. The same logic
applies to `X-Forwarded-For`: a **hop count** is trusted, never a bare `true`. `TRUST_PROXY=1` means
"the last proxy appended the address"; it does not mean "any client may claim any address".

The limiter test is the proof: six sign-in attempts with six different spoofed addresses still trip
the fifth-attempt per-account limit when no proxy is trusted. If spoofing minted new buckets, the sixth
attempt would be `401`, not `429`.

## 4. A baseline needs a fixed dataset

"We should add an index" is not measurable. To make performance work honest, M11 adds:

- `perf:seed` — one workspace, 10 active projects, 1 archived project, 1,020 live tasks, mixed
  statuses/priorities/assignees/dates. It resets only its own workspace and refuses production.
- `perf:load` — signs in once, discovers ids through the API, runs closed-loop workers over four read
  endpoints and prints percentiles. No new dependency.

The dataset is fixed so the **before/after** is meaningful. A number without a dataset is a rumour.

Two subtleties:

- **Closed loop.** `concurrency` is the number of in-flight requests. Throughput includes the client
  machine; it is a ruler, not a capacity promise.
- **Sign in once.** argon2 is deliberately slow; including it in every request would measure the
  password hash, not the read path.

The plans came out sub-millisecond, so no index was added. That is a result, not a failure to find
something. The recorded trigger is a larger task table or a measured p95 regression, not a hunch.

**Check:** why does the load test exit non-zero on any failed request? Because a fast run with hidden
500s is worse than a slow, correct one.

## 5. Verification is part of the design

Every claim in M11 has a command behind it:

| Claim                        | Evidence                                               |
| ---------------------------- | ------------------------------------------------------ |
| The stack starts in order    | `migrate` exits 0, then `api` healthy, then `web`      |
| Same origin still works      | `/`, `/login` fallback, `/api/health` through one port |
| The runtime image is clean   | filesystem audit inside the image                      |
| Proxy spoofing cannot win    | `app.test.ts` with rotating `X-Forwarded-For`          |
| The read path is fast enough | `perf:load` plus `EXPLAIN (ANALYZE, BUFFERS)`          |
| Errors do not leak           | request id on the 500 line; query-free path            |

What is **not** verified is stated as a SKIP: a real sign-in through the local HTTP stack (production
cookies are `Secure`), browser behavior, TLS and multi-instance rate limiting. A SKIP is not a pass.

## 6. Review: what would change the design

- **TLS terminator in front of nginx.** `TRUST_PROXY` becomes 2 (or more), and the outer device must
  overwrite, not append, `X-Forwarded-For`. Otherwise the limiter keys on the terminator's address.
- **Second API instance.** The in-memory limiter multiplies; a shared store is required.
- **Log volume or a log destination.** pino, shipping, sampling and rotation become worth their cost.
- **A larger task table or a p95 regression.** Re-run the baseline; only then add the measured index.

None of these is built now because none has evidence yet. The triggers are recorded in the
[security review](../reviews/security-M11.md) and [observability](../observability.md) so the next person
does not have to rediscover the reasoning.

Continue with [13-exercises.md](13-exercises.md).
