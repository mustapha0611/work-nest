import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { expect, test } from '@playwright/test';

import { DEMO, DEMO_STORAGE_STATE, TEAMMATE, TEAMMATE_STORAGE_STATE } from './fixtures.js';

/**
 * Saves one authenticated browser state per role.
 *
 * The sign-in endpoint is used instead of the form because this is setup, not a
 * journey: `auth.spec.ts` already proves the form works. Two logins per run keep
 * the per-account rate limiter far below its five-attempt window.
 *
 * The demo state is written before the teammate signs in. Both sessions use the
 * same cookie name, so the second login replaces the first in this request
 * context; saving between logins is what keeps them separate.
 */
test('signs in once per role and saves the session state', async ({ request }) => {
  await mkdir(dirname(DEMO_STORAGE_STATE), { recursive: true });

  for (const [account, path] of [
    [DEMO, DEMO_STORAGE_STATE],
    [TEAMMATE, TEAMMATE_STORAGE_STATE],
  ] as const) {
    const response = await request.post('/api/auth/login', { data: account });

    expect(response.status()).toBe(200);
    await request.storageState({ path });
  }
});
