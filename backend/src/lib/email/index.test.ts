import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';
import { createEmailService } from './index.js';
import { EmailUnavailableError } from './transport.js';

function productionEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://worknest.example',
    DATABASE_URL: 'postgresql://worknest:secret@db.example:5432/worknest?schema=public',
    ...overrides,
  };
}

const message = {
  to: 'person@example.com',
  subject: 'Verify your email',
  text: 'https://app.example/verify#secret-token',
};

describe('createEmailService', () => {
  it('uses an available outbox in development and captures what is sent', async () => {
    const service = createEmailService(loadEnv({}));

    expect(service.available).toBe(true);
    expect(service.outbox).not.toBeNull();

    await service.send(message);

    const captured = service.outbox?.list('person@example.com') ?? [];
    expect(captured).toHaveLength(1);
    expect(captured[0]).toMatchObject({
      to: 'person@example.com',
      subject: 'Verify your email',
      text: 'https://app.example/verify#secret-token',
    });
  });

  it('uses the outbox in the test environment too', () => {
    const service = createEmailService(loadEnv({ NODE_ENV: 'test' }));

    expect(service.available).toBe(true);
    expect(service.outbox).not.toBeNull();
    expect(service.outbox?.available).toBe(true);
  });

  it('gives each service instance its own outbox', async () => {
    const first = createEmailService(loadEnv({}));
    const second = createEmailService(loadEnv({}));

    await first.send(message);

    expect(first.outbox?.list()).toHaveLength(1);
    expect(second.outbox?.list()).toEqual([]);
  });

  it('is unavailable when the transport is none outside production', async () => {
    const service = createEmailService(loadEnv({ EMAIL_TRANSPORT: 'none' }));

    expect(service.available).toBe(false);
    expect(service.outbox).toBeNull();
    await expect(service.send(message)).rejects.toBeInstanceOf(EmailUnavailableError);
  });

  it('defaults to none in production, with no outbox to leak links into', async () => {
    const service = createEmailService(loadEnv(productionEnv()));

    expect(service.available).toBe(false);
    expect(service.outbox).toBeNull();
    await expect(service.send(message)).rejects.toBeInstanceOf(EmailUnavailableError);
  });

  it('refuses an outbox env assembled by hand in production', () => {
    const env = { ...loadEnv(productionEnv()), EMAIL_TRANSPORT: 'outbox' as const };

    expect(() => createEmailService(env)).toThrow(/outbox in production/i);
  });

  it('accepts an explicit none in production', () => {
    const service = createEmailService(loadEnv(productionEnv({ EMAIL_TRANSPORT: 'none' })));

    expect(service.available).toBe(false);
    expect(service.outbox).toBeNull();
  });

  it('does not retain the message or echo it in the error when unavailable', async () => {
    const service = createEmailService(loadEnv({ EMAIL_TRANSPORT: 'none' }));

    const error: unknown = await service.send(message).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(EmailUnavailableError);
    expect(error instanceof Error ? error.message : '').not.toContain('secret-token');
    expect(error instanceof Error ? error.message : '').not.toContain('person@example.com');

    // Still unavailable on a second attempt: nothing was queued for a retry.
    expect(service.outbox).toBeNull();
    await expect(service.send(message)).rejects.toBeInstanceOf(EmailUnavailableError);
  });
});
