# Security review — M11

**Date:** 2026-12-12
**Scope:** the deployment, proxy and dependency changes introduced in M11, and the deployment-related
follow-ups from [the M10 review](security-M10.md).
**Reviewer:** orchestrator, following `.opencode/skills/auth-security-review`.
**Status:** scoped review with command evidence, not a penetration test or a certification. Behavior
that needs a TLS terminator, a browser or a second host is marked **NOT RUN** where relevant.

## 1. What changed since M10

- A production-like topology: nginx serves the Angular build and proxies `/api`; only `web` publishes
  a port; `api` and `db` are reachable only on the Compose network (`compose.prod.yaml`).
- A multi-stage API image whose runtime stage contains pruned production dependencies and no build
  tooling (`backend/Dockerfile`).
- A validated `TRUST_PROXY` hop count, applied before any middleware reads `req.ip`
  (`config/env.ts`, `app.ts`).
- Request correlation ids and a redacted one-line request log (`lib/request-id.ts`,
  `middleware/request-logger.ts`).
- nginx overwrites `X-Request-Id` with its own `$request_id` and appends the peer address to
  `X-Forwarded-For`; security headers are scoped so API responses keep Helmet's headers only.

## 2. Findings and status

| ID  | M10 finding                                       | M11 status            | Evidence                                                          |
| --- | ------------------------------------------------- | --------------------- | ----------------------------------------------------------------- |
| F1  | Prisma CLI and `effect` in the production graph   | **Fixed**             | Runtime image audit in §3                                         |
| F3  | No trusted-proxy setting, so `req.ip` is wrong    | **Fixed**             | `TRUST_PROXY` config + proxy tests in §4                          |
| F4  | Rate-limit counters are in memory and per process | Accepted with trigger | Trigger: more than one API instance or observed coordinated abuse |
| F8  | Only sign-in is rate limited                      | Accepted with trigger | Trigger: public traffic or measured latency/connection pressure   |
| F9  | Expired sessions are never pruned                 | Accepted with trigger | Trigger: `Session` table size or a retention requirement          |
| F10 | Advisories in lint/build tooling                  | Deferred with trigger | Trigger: a deliberate `typescript-eslint` bump; dev-only chain    |
| F5  | Authenticated responses had no cache directive    | **Fixed** (M10)       | Unchanged: `/api` still sends `Cache-Control: no-store`           |
| F2  | Production could start on development defaults    | **Fixed** (M10)       | Production env refinements still covered by tests                 |
| F7  | CSRF relies on SameSite=Lax                       | Accepted with trigger | Trigger: cross-origin API or `SameSite=None`                      |
| F11 | Public OpenAPI document                           | Accepted (no change)  | Contract only; no secrets                                         |
| F12 | Swagger UI without CSP in non-production          | Accepted (no change)  | Route not mounted in production; verified 404                     |

No M10 item was silently dropped.

## 3. Runtime image audit

The audit is a filesystem check inside the built image, not a claim from `package.json`. The image was
rebuilt from the Phase 4 commit before the check.

Command:

```text
docker run --rm worknest-api:check node -e "const fs=require('node:fs'); const checks=[['prisma','absent'],['@prisma/config','absent'],['effect','absent'],['@prisma/client','present'],['swagger-ui-express','present'],['typescript','absent']]; let failed=false; for (const [p,expected] of checks) { const exists=fs.existsSync('/app/node_modules/'+p); const ok=(expected==='present')===exists; console.log((ok?'OK   ':'FAIL ')+p+': '+(exists?'present':'absent')+' (expected '+expected+')'); if(!ok) failed=true; } console.log('--- top-level packages: '+fs.readdirSync('/app/node_modules').length); process.exit(failed?1:0)"
```

Output:

```text
OK   prisma: absent (expected absent)
OK   @prisma/config: absent (expected absent)
OK   effect: absent (expected absent)
OK   @prisma/client: present (expected present)
OK   swagger-ui-express: present (expected present)
OK   typescript: absent (expected absent)
--- top-level packages: 152
```

Why this works: `npm prune --omit=dev --omit=peer --omit=optional` is required in the `prod-deps`
stage. `--omit=peer` alone leaves Prisma's CLI installed because npm classifies the optional peer as
`devOptional`; `--omit=optional` removes it. `@prisma/client` stays because the generated client is
the actual runtime dependency. `swagger-ui-express` stays because `docs-router.ts` imports it at
startup; making that import dynamic is a recorded follow-up, not a passing fix.

The same image was started against the development database and checked:

```text
Up 5 seconds
health=200
docs=404
openapi=200
```

So the runtime image is not only smaller; it boots, serves health, omits Swagger UI in production and
still publishes the OpenAPI contract.

## 4. Proxy and address trust

`TRUST_PROXY` accepts only an integer hop count `1`–`10` or empty. `true` fails startup, because
trusting every hop lets a client choose its own address through `X-Forwarded-For`.

Tests in `backend/src/app.test.ts` (19 tests in the file) prove:

| Test                                                          | Result | What it proves                                                       |
| ------------------------------------------------------------- | ------ | -------------------------------------------------------------------- |
| `ignores X-Forwarded-For when no proxy is trusted`            | PASS   | The logged `req.ip` stays the socket address, not the header         |
| `uses the address appended by the trusted proxy`              | PASS   | With `TRUST_PROXY=1`, `req.ip` is the last `X-Forwarded-For` entry   |
| `cannot rotate the sign-in limiter key with a spoofed header` | PASS   | Six attempts with different spoofed addresses still trip the 5-limit |
| `reuses a safe client id when one proxy is trusted`           | PASS   | A well-formed proxied request id is kept                             |
| `ignores a client-supplied id when no proxy is trusted`       | PASS   | A direct client cannot choose its correlation id                     |

The limiter test is the important one: without trust, rotating `X-Forwarded-For` cannot mint new
buckets. It returns `401` for the first five attempts and `429` for the sixth, which is the
per-account limit of five.

### Why `TRUST_PROXY=1` is correct for this topology, and when it is not

nginx sets `X-Forwarded-For $proxy_add_x_forwarded_for`, which **appends** the TCP peer address to
whatever the client sent. With one trusted hop, Express reads that appended last entry and ignores the
client's earlier values.

This assumes nginx is the outermost proxy. If a TLS terminator, CDN or load balancer is placed in
front of nginx, the peer nginx sees is that device, not the browser. The deployment must then set a
higher hop count and configure the outer device to overwrite (not merely append to) the header.
Getting this wrong does not open an authorization hole, but it makes the limiter key on the wrong
address. That is stated here so it is a deployment decision, not a guess.

A deployment that exposes the API directly (no proxy) must leave `TRUST_PROXY` empty. The production
image is designed to sit behind `web`; the API port is not published.

## 5. Dependency audit

`npm audit --omit=dev` was rerun, not fixed:

```text
# npm audit report

effect  <=3.22.0
Severity: high
Effect: ReDoS in Schema.TemplateLiteral compiled regex - https://github.com/advisories/GHSA-7589-6fvf-x4pw
fix available via `npm audit fix --force`
Will install prisma@6.12.0, which is a breaking change
node_modules/effect
  @prisma/config  >=6.13.0-dev.1
  Depends on vulnerable versions of effect
  node_modules/@prisma/config
    prisma  >=6.13.0-dev.1
    Depends on vulnerable versions of @prisma/config
    node_modules/prisma

3 high severity vulnerabilities
```

Decision: **do not run `npm audit fix --force` and do not downgrade Prisma.** The suggested fix is a
breaking major-version downgrade. The advisory is a ReDoS in Prisma's configuration parser; the API
never imports that path and the runtime image does not contain it (§3). The vulnerable chain is now a
build/migration-tool concern, not a request-reachable production concern.

The `migrate` service still uses a separate image stage that keeps the Prisma CLI. That stage runs
only during deployment and exits; it does not serve traffic. This is an accepted supply-chain surface
with the same trigger as before: a Prisma 7.x release that fixes `effect` should be adopted on the
normal dependency cadence.

## 6. Deferred controls and triggers

- **Shared rate-limit store.** Deferred. Trigger: more than one API instance, or observed
  credential-stuffing that spans instances. A single-instance in-memory store is correct today; Redis
  adds an operational failure mode that no current requirement justifies.
- **Global API rate limit.** Deferred. Trigger: public traffic, or measured latency/connection
  pressure. The permission model bounds the data an abusive caller can reach; the risk is
  availability.
- **Session pruning.** Deferred. Trigger: `Session` table size or a retention policy. A request-time
  delete would add a write to every read, so it belongs in scheduled work.
- **Swagger UI dynamic import.** Follow-up. It is a runtime dependency only because of the startup
  import; removing it from the production image is a small, separate change.
- **Unprivileged nginx / read-only root filesystem.** Follow-up hardening. The current `web` image
  runs nginx as its default user; this is not claimed as hardened.
- **Log shipping, sampling and rotation.** Deferred until there is an operator destination. Logs go
  to the container runtime today.

## 7. Residual risks and limitations

- No TLS is configured in this repository. The edge must terminate TLS; production cookies are
  `Secure`, so a plain-HTTP local stack cannot complete a real sign-in. That limitation is recorded in
  `docs/deployment.md`, not worked around by weakening the cookie.
- No penetration test, fuzzing or browser CSRF attempt was run.
- The containered stack was smoke-tested on one host with one API instance; multi-instance behavior
  (F4) was reasoned from code, not exercised.
- `npm audit` reflects the registry on 2026-12-12.
- The OpenAPI document remains public by design; it contains no account data, token or secret.

## 8. Follow-ups

1. Adopt a Prisma 7.x release that removes the vulnerable `effect`, then rebuild and rerun the image
   audit.
2. Make `swagger-ui-express` a dynamic import so the production image can drop it.
3. Add a shared rate-limit store and a global limiter when the deployment is public or multi-instance.
4. Add scheduled session pruning with the first scheduled-work mechanism.
5. Run nginx unprivileged with a read-only root filesystem as a separate hardening change.
