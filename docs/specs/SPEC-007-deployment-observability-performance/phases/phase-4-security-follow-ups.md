# Phase 4: Image audit and security follow-ups

**Status:** validated
**Depends on:** Phase 1 (images and compose), Phase 2 (request logging)

## Goal

Close or explicitly defer every deployment-related finding from the M10 security review, with
evidence. In particular, prove that the vulnerable Prisma CLI chain is absent from the runtime image,
prove the trusted-proxy behavior with spoofing tests, and record the triggers for the controls that
are intentionally not built yet.

## Files

### Create

- `docs/reviews/security-M11.md` — findings, verification commands and results.
- Additional spoofing tests in `backend/src/app.test.ts` or a focused middleware test.

### Modify

- `docs/reviews/security-M10.md` — update F1/F3/F4/F9 statuses with links to M11 evidence.
- `compose.prod.yaml` — only if the audit finds a real gap.
- `backend/Dockerfile` — only if the audit finds a real gap.

### Do not touch

- Session design, rate-limiter limits or account deactivation behavior.
- Application features unrelated to deployment security.

## Requirements

- The runtime image audit checks `prisma`, `@prisma/client` (expected present), `@prisma/config`,
  `effect`, `swagger-ui-express` (expected present) and `typescript` (expected absent).
- `TRUST_PROXY` behavior is proven: with `1`, `req.ip` comes from the last `X-Forwarded-For` entry;
  without it, the socket address is used.
- A spoofed `X-Forwarded-For` from a non-trusted deployment cannot change the limiter key. Document
  that this depends on the proxy overwriting the header; a direct-to-API deployment must not set a
  hop count.
- `X-Request-Id` spoofing is covered: bounded pattern, ignored without trust.
- The review states, with triggers, why these are deferred:
  - shared rate-limit store (multi-instance or observed coordinated abuse);
  - global API rate limit (abuse evidence, not a guess);
  - session pruning (table size or retention policy).
- `npm audit --omit=dev` is rerun and its output recorded, not auto-fixed.

## Acceptance criteria

- [x] The runtime image audit passes and its exact command/output is in the review.
- [x] Proxy spoofing tests pass.
- [x] Every M10 deployment finding has a status: fixed, accepted with trigger, or deferred with
      trigger. None is silently dropped.
- [x] `npm audit --omit=dev` output is recorded.
- [x] No `npm audit fix --force` is run and no Prisma downgrade happens.

## Validation

```text
npm run typecheck
npm test -w backend
docker run --rm worknest-api:check node -e "const fs=require('node:fs'); for (const p of ['prisma','@prisma/config','effect']) { if (fs.existsSync('/app/node_modules/'+p)) { console.error('present: '+p); process.exit(1); } } console.log('runtime dependency audit OK')"
npm audit --omit=dev
```

## Notes for the implementer

- The audit is a filesystem check inside the built image, not a claim from `package.json`.
- `@prisma/client` and its runtime WASM are required by the generated client; do not remove them.
- `swagger-ui-express` is still a runtime dependency because the app imports it at startup. Record
  the dynamic-import change as a follow-up, not as a passing fix.
- Use a capturing logger in tests to assert `req.ip`; do not add a diagnostic route to production.
