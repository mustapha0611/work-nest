import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

/**
 * A minimal valid production configuration, so the email tests below can vary
 * one variable without repeating the three that production already requires.
 */
function productionEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://worknest.example',
    DATABASE_URL: 'postgresql://worknest:secret@db.example:5432/worknest?schema=public',
    ...overrides,
  };
}

describe('loadEnv', () => {
  it('applies development defaults when nothing is configured', () => {
    const env = loadEnv({});

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.APP_ORIGIN).toBe('http://localhost:4200');
  });

  it('coerces the port into a number', () => {
    expect(loadEnv({ PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a non-numeric port', () => {
    expect(() => loadEnv({ PORT: 'not-a-port' })).toThrow(/PORT/);
  });

  it('rejects a port outside the valid range', () => {
    expect(() => loadEnv({ PORT: '70000' })).toThrow(/PORT/);
  });

  it('rejects an unsupported NODE_ENV', () => {
    expect(() => loadEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('rejects an invalid application origin', () => {
    expect(() => loadEnv({ APP_ORIGIN: 'not a url' })).toThrow(/APP_ORIGIN/);
  });

  it('defaults the database URL to the local Docker database', () => {
    expect(loadEnv({}).DATABASE_URL).toBe(
      'postgresql://worknest:worknest_dev_only@localhost:5432/worknest?schema=public',
    );
  });

  it('does not trust a proxy by default', () => {
    expect(loadEnv({}).TRUST_PROXY).toBe(false);
  });

  it('accepts a trusted proxy hop count', () => {
    expect(loadEnv({ TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(loadEnv({ TRUST_PROXY: '10' }).TRUST_PROXY).toBe(10);
  });

  it('rejects trusting every proxy', () => {
    expect(() => loadEnv({ TRUST_PROXY: 'true' })).toThrow(/TRUST_PROXY/);
  });

  it('rejects a hop count outside 1 to 10', () => {
    expect(() => loadEnv({ TRUST_PROXY: '0' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ TRUST_PROXY: '11' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ TRUST_PROXY: 'edge' })).toThrow(/TRUST_PROXY/);
  });

  it('rejects a database URL that is not a URL', () => {
    expect(() => loadEnv({ DATABASE_URL: 'worknest' })).toThrow(/DATABASE_URL/);
  });

  it('refuses to start production on the development database', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        APP_ORIGIN: 'https://worknest.example',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('refuses a plain-http application origin in production', () => {
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        APP_ORIGIN: 'http://worknest.example',
        DATABASE_URL: 'postgresql://worknest:secret@db.example:5432/worknest?schema=public',
      }),
    ).toThrow(/https/);
  });

  it('accepts an explicit production configuration', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      APP_ORIGIN: 'https://worknest.example',
      DATABASE_URL: 'postgresql://worknest:secret@db.example:5432/worknest?schema=public',
    });

    expect(env.NODE_ENV).toBe('production');
  });

  it('defaults the email transport to the outbox outside production', () => {
    expect(loadEnv({}).EMAIL_TRANSPORT).toBe('outbox');
    expect(loadEnv({ NODE_ENV: 'test' }).EMAIL_TRANSPORT).toBe('outbox');
  });

  it('accepts an explicit outbox outside production', () => {
    expect(loadEnv({ NODE_ENV: 'development', EMAIL_TRANSPORT: 'outbox' }).EMAIL_TRANSPORT).toBe(
      'outbox',
    );
  });

  it('accepts an explicit none outside production', () => {
    expect(loadEnv({ NODE_ENV: 'test', EMAIL_TRANSPORT: 'none' }).EMAIL_TRANSPORT).toBe('none');
  });

  it('rejects an unknown email transport', () => {
    expect(() => loadEnv({ EMAIL_TRANSPORT: 'smtp' })).toThrow(/EMAIL_TRANSPORT/);
  });

  it('defaults a production configuration without EMAIL_TRANSPORT to none', () => {
    // A deployment that predates this variable must still start, with mail off.
    const env = loadEnv(productionEnv());

    expect(env.EMAIL_TRANSPORT).toBe('none');
  });

  it('accepts an explicit none in production', () => {
    expect(loadEnv(productionEnv({ EMAIL_TRANSPORT: 'none' })).EMAIL_TRANSPORT).toBe('none');
  });

  it('rejects the outbox in production', () => {
    expect(() => loadEnv(productionEnv({ EMAIL_TRANSPORT: 'outbox' }))).toThrow(/EMAIL_TRANSPORT/);
    expect(() => loadEnv(productionEnv({ EMAIL_TRANSPORT: 'outbox' }))).toThrow(
      /not allowed in production/,
    );
  });

  it('defaults the email TTLs', () => {
    const env = loadEnv({});

    expect(env.EMAIL_VERIFICATION_TTL_HOURS).toBe(24);
    expect(env.INVITATION_TTL_DAYS).toBe(7);
  });

  it('coerces the TTLs and accepts their boundaries', () => {
    expect(loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: '1' }).EMAIL_VERIFICATION_TTL_HOURS).toBe(1);
    expect(loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: '72' }).EMAIL_VERIFICATION_TTL_HOURS).toBe(72);
    expect(loadEnv({ INVITATION_TTL_DAYS: '1' }).INVITATION_TTL_DAYS).toBe(1);
    expect(loadEnv({ INVITATION_TTL_DAYS: '30' }).INVITATION_TTL_DAYS).toBe(30);
  });

  it('rejects a verification TTL outside 1 to 72 hours', () => {
    expect(() => loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: '0' })).toThrow(
      /EMAIL_VERIFICATION_TTL_HOURS/,
    );
    expect(() => loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: '73' })).toThrow(
      /EMAIL_VERIFICATION_TTL_HOURS/,
    );
    expect(() => loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: '1.5' })).toThrow(
      /EMAIL_VERIFICATION_TTL_HOURS/,
    );
    expect(() => loadEnv({ EMAIL_VERIFICATION_TTL_HOURS: 'soon' })).toThrow(
      /EMAIL_VERIFICATION_TTL_HOURS/,
    );
  });

  it('rejects an invitation TTL outside 1 to 30 days', () => {
    expect(() => loadEnv({ INVITATION_TTL_DAYS: '0' })).toThrow(/INVITATION_TTL_DAYS/);
    expect(() => loadEnv({ INVITATION_TTL_DAYS: '31' })).toThrow(/INVITATION_TTL_DAYS/);
    expect(() => loadEnv({ INVITATION_TTL_DAYS: 'forever' })).toThrow(/INVITATION_TTL_DAYS/);
  });
});
