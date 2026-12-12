import { describe, expect, it } from 'vitest';
import { isSafeRequestId, newRequestId, resolveRequestId } from './request-id.js';

describe('request ids', () => {
  it('generates a safe uuid', () => {
    const id = newRequestId();

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(isSafeRequestId(id)).toBe(true);
  });

  it('rejects short, long and decorated values', () => {
    expect(isSafeRequestId('short')).toBe(false);
    expect(isSafeRequestId('has space')).toBe(false);
    expect(isSafeRequestId('semi;colon')).toBe(false);
    expect(isSafeRequestId('x'.repeat(129))).toBe(false);
    expect(isSafeRequestId(undefined)).toBe(false);
  });

  it('ignores an incoming id when no proxy is trusted', () => {
    expect(resolveRequestId('client-request-1', false)).not.toBe('client-request-1');
  });

  it('reuses a safe incoming id when a proxy is trusted', () => {
    expect(resolveRequestId('client-request-1', 1)).toBe('client-request-1');
  });

  it('replaces a malformed incoming id even when a proxy is trusted', () => {
    expect(resolveRequestId('bad id!', 1)).not.toBe('bad id!');
  });
});
