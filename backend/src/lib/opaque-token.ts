import { createHash, randomBytes } from 'node:crypto';

/**
 * Opaque tokens: a credential the holder presents, with no meaning of its own.
 *
 * A session cookie, an email-verification link and a future single-use token are
 * the same shape — random bytes handed to the holder, a hash kept by the server.
 * Keeping that shape in one place means the length, the encoding and the hashing
 * choice are reviewed once instead of per feature.
 *
 * Why not a UUID v7? An identifier is optimised to be findable and sortable; a
 * credential is optimised to be unguessable, and those are opposite goals. A v7
 * id stamps the creation time into the value and leaves the remaining entropy to
 * the generator's discretion. `randomBytes` has exactly one job.
 */
const TOKEN_BYTES = 32;

/** 32 bytes of CSPRNG output, encoded as 43 URL-safe characters. */
export function generateOpaqueToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/**
 * Hashes a token for storage.
 *
 * SHA-256, not argon2: the token is 256 bits of uniform randomness, so there is
 * no dictionary to defend against and no candidate list to iterate through. The
 * deliberately slow hashing that protects passwords would add cost to *every*
 * request that presents a token — and to every verification link redeemed — for
 * no benefit.
 *
 * Hex rather than base64url so a stored digest is easy to compare by eye in a
 * query and can never be mistaken for a token a client sent.
 *
 * The raw token is never stored, logged or put in an error message: only this
 * function's output crosses the boundary into the database.
 */
export function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
