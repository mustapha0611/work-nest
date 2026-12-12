# Observability

WorkNest currently has **logs, not metrics or traces**. This page explains what is emitted, where it
goes, how to use it, and what is intentionally missing. The decision behind the format is
[ADR 0011](decisions/0011-request-logging-and-correlation.md).

## Where logs come from

| Process | Output                                  | Notes                                                   |
| ------- | --------------------------------------- | ------------------------------------------------------- |
| `api`   | One JSON object per line on stdout      | Startup/shutdown, request completion, unexpected errors |
| `web`   | nginx access/error log on stdout/stderr | Includes an upstream request id for proxied requests    |
| `db`    | PostgreSQL container log                | Not parsed by the application                           |

Read them from Compose:

```powershell
docker compose --env-file .env.production -f compose.prod.yaml logs -f api
docker compose --env-file .env.production -f compose.prod.yaml logs -f web
```

Logs are not written to files, rotated or shipped anywhere. The container runtime owns retention.

## The request line

Every non-health API request ends with one line shaped like this:

```json
{
  "level": "info",
  "time": "2026-12-12T13:44:18.921Z",
  "message": "request.completed",
  "requestId": "5d0e7c2a-6d1f-4a55-9a9d-2f0e1d7c8b11",
  "method": "GET",
  "path": "/api/workspaces/01a26a59-262e-7038-929b-7e9c87ec76d6/dashboard",
  "status": 200,
  "durationMs": 84.27,
  "ip": "203.0.113.5",
  "userId": "01a26a59-1f33-7c2e-8b40-5a0f2c7d1e66"
}
```

| Field        | Use                                                                    |
| ------------ | ---------------------------------------------------------------------- |
| `requestId`  | Join this line to the proxy log, a 500 line and the client's report    |
| `method`     | Narrow to writes (`POST`/`PATCH`/`DELETE`) when investigating a change |
| `path`       | Locate the handler; query strings are deliberately absent              |
| `status`     | `4xx` is caller behaviour, `5xx` is the server's problem               |
| `durationMs` | Spot a slow request; compare with [performance.md](performance.md)     |
| `ip`         | The resolved client address, not the proxy's, when trust is configured |
| `userId`     | Present only after authentication; absent on public or failed requests |

`/api/health` is deliberately quiet: it still returns an `X-Request-Id`, but no completion line. The
Docker healthcheck calls it repeatedly and would otherwise dominate the stream.

## Correlation flow

```text
browser
  │  X-Request-Id (client value ignored without trust)
  ▼
nginx ── overwrites X-Request-Id with $request_id ──▶ api
  │                                                   │
  │ nginx access log                                  │ request.completed
  └──────────────────── same id ─────────────────────┘
```

With `TRUST_PROXY=1`, the API reuses nginx's value when it matches the safe pattern. The value is
returned to the browser in `X-Request-Id`, so a user can quote it in a report.

Without a trusted proxy (local development), the API generates a UUID and ignores any client-supplied
value. A direct client cannot choose what appears in the logs.

## Handling a report

1. Ask for the `X-Request-Id` from the failed response, or the time and the action.
2. Search the API log for that id. You should find one `request.completed` line, and possibly one
   `Unhandled request error` line with the same id.
3. If the line is missing, check nginx's log for the same id to see whether the request reached the
   API, and check the `api` container is running.
4. Use `userId` to confirm who was affected. Do not ask for or log their email, cookie or token.
5. Use `durationMs` and `status` to decide whether this is application logic, database latency or the
   client. Query plans are in [performance.md](performance.md).

Example search:

```powershell
docker compose --env-file .env.production -f compose.prod.yaml logs api |
  Select-String '5d0e7c2a-6d1f-4a55-9a9d-2f0e1d7c8b11'
```

## What is never logged

- Passwords, password hashes, session tokens, cookies or authorization headers.
- Request/response bodies.
- Query strings (search terms can be user data).
- Email addresses or display names.

`logger.ts` additionally redacts keys matching `password|token|cookie|authorization|secret|email` as
a safety net. If a new log line needs identity, use `userId`, not email.

## Incidents the current logs can and cannot answer

| Question                                   | Answerable today                                   |
| ------------------------------------------ | -------------------------------------------------- |
| Which request failed and for whom?         | Yes — id, status, path, user                       |
| Was it slow, and how slow?                 | Yes — `durationMs`                                 |
| Did the database query cause the slowness? | Not from logs alone; run the query plan separately |
| How many requests per minute over a day?   | Not without collecting the lines                   |
| Did error rate or p95 cross a threshold?   | Not automatically; no metrics or alerts            |
| Which deploy introduced the change?        | Only by correlating time with the release record   |

## Deliberate gaps and triggers

| Gap                               | Trigger to revisit                                                       |
| --------------------------------- | ------------------------------------------------------------------------ |
| No log shipping/aggregation       | More than one host, or a need to search logs after a container is gone   |
| No sampling or rotation           | Measured log volume that affects disk or CPU, or a retention requirement |
| No pino/structured transport      | Measured logging cost, or a need for transports, levels and async sinks  |
| No metrics (RPS, p95, error rate) | A public deployment, or the first time someone asks for a trend          |
| No alerting                       | A promised response time or an on-call rotation                          |
| Only sign-in is rate limited      | Public traffic or measured latency/connection pressure                   |
| No abort/close request event      | Evidence that dropped connections matter for support                     |
| No request body or query in logs  | A support case that cannot be resolved from the path and status          |

Adopting any of these is a separate change with its own operational trade-offs. None is required for
the current single-host, single-instance deployment.
