# ADR 0011: Request correlation and one-line structured logging

- Status: Accepted
- Date: 2026-12-12

## Context

Once the API is deployed behind a proxy, an operator needs to answer two questions quickly:

1. **What happened to this one request?** A user reports a failure; the logs are a stream of lines
   from every concurrent request.
2. **Can the proxy log and the API log be joined?** nginx has its own request id and access log; the
   API has its own process.

The existing logger already emits one JSON object per line, but request logging was inconsistent and
nothing tied a line to a response. There was no place to put a correlation id, and no defence against
a future feature accidentally logging a password or a session cookie.

The obvious alternative is a logging framework (pino) plus an observability stack (OpenTelemetry,
shipping, sampling). That is a large dependency and operational surface for a single-process
educational deployment.

## Decision

### Correlation id

- `middleware/request-logger.ts` runs before Helmet and routing. It chooses an id for every request and
  sets it on `X-Request-Id` before any handler can fail.
- Without proxy trust, an incoming `X-Request-Id` is ignored. A direct client cannot choose an id that
  appears in logs.
- With `TRUST_PROXY` set, a well-formed incoming id is reused, so nginx's `$request_id` and the API
  line agree. The value must match `^[A-Za-z0-9._-]{8,128}$`; a malformed header is replaced, not
  trusted.
- A generated id is a UUID v4. nginx's `$request_id` is 32 hex characters; both are safe in a header
  and a log line.

### The completion line

One `request.completed` line is written on the response's `finish` event, after `req.user` exists:

| Field        | Meaning                                                    |
| ------------ | ---------------------------------------------------------- |
| `requestId`  | The correlation id, also returned in `X-Request-Id`        |
| `method`     | HTTP method                                                |
| `path`       | `req.originalUrl` without the query string                 |
| `status`     | Response status code                                       |
| `durationMs` | `process.hrtime.bigint()` delta, rounded to two decimals   |
| `ip`         | `req.ip`, resolved through Express's trusted-proxy setting |
| `userId`     | Present only after authentication resolved the session     |

`GET /api/health` still receives an id and returns it, but is **not logged**. Docker healthchecks call
it every few seconds; logging it would bury the requests an operator needs.

The central 500 handler logs the same `requestId` and `userId` with a query-free path, so an error can
be joined to the request line.

### Redaction

`lib/logger.ts` recursively replaces values whose key matches
`password|token|cookie|authorization|secret|email` with `[REDACTED]`, to a depth of six. The request
logger never passes a body, cookie, authorization header or email in the first place; redaction is a
safety net for a future careless call, not permission to log secrets. The caller's object is not
mutated.

### What is deliberately not logged

- Query strings (a search term can be user data).
- Request or response bodies.
- Cookies, authorization headers, session tokens.
- Email addresses, password hashes, user display names.

## Alternatives considered

- **pino and pino-http.** Faster, with mature redaction and transports. It is also another dependency
  and configuration surface; the current logger writes one JSON line and is trivially readable. The
  trigger for pino is a measured logging cost or a requirement for transports/sampling, not volume
  alone.
- **Log the full URL including query.** Easier debugging, but it writes search terms and potential
  identifiers to disk. The path plus method is enough to locate the handler; the query is not.
- **Trust any incoming `X-Request-Id`.** Lets a client choose arbitrary log values, including
  injection attempts. The trust boundary belongs to the proxy.
- **Log healthchecks.** Produces a predictable majority-healthy log that hides real traffic.
- **OpenTelemetry tracing now.** Gives cross-service spans, but there is one service and no collector.
  The request id is the useful 90% at a fraction of the cost.

## Consequences

- An operator can take `X-Request-Id` from a user report or a response header and find the matching
  `request.completed` line (and any 500 line) with one search.
- Log volume is one line per non-health request. A slow request is visible as `durationMs` and can be
  joined to the database plans in [performance.md](../performance.md).
- Aborted requests never emit `finish`, so they have no completion line. Adding an abort event is
  deferred until it is needed; it would need a separate field to avoid counting twice.
- There is no shipping, rotation, sampling or alerting. Logs live in the container runtime. The
  triggers for adding a destination are recorded in [observability.md](../observability.md).
- `pino` is not installed. The trigger to adopt it is a measured logging cost or a transport
  requirement, not a wish for a familiar library.
