import { randomUUID } from 'node:crypto';

/** Response header that carries the correlation id back to the caller. */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Deliberately narrow: ids end up in logs and in a header, so they may not
 * contain whitespace, newlines or characters that invite log injection.
 */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export function newRequestId(): string {
  return randomUUID();
}

export function isSafeRequestId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_REQUEST_ID.test(value);
}

/**
 * Chooses the id for one request.
 *
 * Without a trusted proxy, the incoming header is attacker-controlled and is
 * ignored. With one, nginx overwrites `X-Request-Id` with its own `$request_id`,
 * so accepting a well-formed value lets the proxy log and the API log agree.
 * The pattern check still applies: a malformed value is replaced, not trusted.
 */
export function resolveRequestId(incoming: string | undefined, trustProxy: false | number): string {
  if (trustProxy !== false && isSafeRequestId(incoming)) {
    return incoming;
  }

  return newRequestId();
}
