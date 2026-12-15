import { describe, expect, it } from 'vitest';
import { generateOpaqueToken, hashOpaqueToken } from './opaque-token.js';

describe('generateOpaqueToken', () => {
  it('produces 32 bytes encoded as 43 URL-safe characters', () => {
    const token = generateOpaqueToken();

    expect(token).toHaveLength(43);
    // base64url has no `+`, `/` or `=`, so the token survives a URL fragment,
    // a cookie and a JSON body without escaping.
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('does not repeat across many samples', () => {
    const samples = new Set<string>();

    for (let index = 0; index < 1000; index += 1) {
      samples.add(generateOpaqueToken());
    }

    expect(samples.size).toBe(1000);
  });
});

describe('hashOpaqueToken', () => {
  it('is a deterministic 64-character hex SHA-256 digest', () => {
    const hash = hashOpaqueToken('a-fixed-token');

    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashOpaqueToken('a-fixed-token')).toBe(hash);
  });

  it('gives different digests for different inputs', () => {
    expect(hashOpaqueToken('first-token')).not.toBe(hashOpaqueToken('second-token'));
    // A single changed character is enough: there is no partial match to exploit.
    expect(hashOpaqueToken('first-token')).not.toBe(hashOpaqueToken('first-tokeN'));
  });

  it('never returns the token itself', () => {
    const token = generateOpaqueToken();

    expect(hashOpaqueToken(token)).not.toBe(token);
    expect(hashOpaqueToken(token)).not.toContain(token);
  });

  it('matches the published SHA-256 of a known input', () => {
    // NIST test vector: SHA-256("abc").
    expect(hashOpaqueToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
