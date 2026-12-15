import { generateOpaqueToken, hashOpaqueToken } from './opaque-token.js';

/**
 * Session tokens are a credential, not an identifier.
 *
 * The mechanics — 32 bytes from `randomBytes`, base64url, SHA-256 hex at rest —
 * live in `opaque-token.ts` so verification tokens share one reviewed
 * implementation. These wrappers keep the session-specific names so existing
 * call sites do not change.
 */

/** 32 bytes of CSPRNG output, encoded as 43 URL-safe characters. */
export function generateSessionToken(): string {
  return generateOpaqueToken();
}

/**
 * Hashes a token for storage.
 *
 * SHA-256, not argon2: see `hashOpaqueToken`. The raw token is never stored.
 */
export function hashSessionToken(token: string): string {
  return hashOpaqueToken(token);
}
