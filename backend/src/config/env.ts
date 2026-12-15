import { z } from 'zod';
import { LOG_LEVELS } from '../lib/logger.js';

const DEVELOPMENT_DATABASE_URL =
  'postgresql://worknest:worknest_dev_only@localhost:5432/worknest?schema=public';

/**
 * Trusted reverse-proxy setting.
 *
 * Express accepts `true` here, which trusts every hop and lets any caller claim
 * any address through `X-Forwarded-For`. That would defeat the sign-in limiter
 * and make logs lie. Only a hop count is accepted: `1` means "the last proxy is
 * trusted, use the address it appended". Multiple hops can be expressed as
 * `2`-`10`; a subnet-based configuration is a deliberate future change.
 */
const trustProxySchema = z
  .string()
  .trim()
  .default('')
  .transform((value, ctx) => {
    if (value === '') {
      return false;
    }

    if (!/^([1-9]|10)$/.test(value)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'TRUST_PROXY must be a hop count between 1 and 10, or empty. `true` is not allowed.',
      });
      return z.NEVER;
    }

    return Number(value);
  });

/**
 * Environment contract for the API process.
 *
 * Every variable has a development-safe default so the API can start directly
 * after a clone. Production is different: inheriting those defaults would mean
 * an https page talking to a plain-http API or a deployment quietly using the
 * local development database. The refinements below turn that mistake into a
 * startup failure instead of a running misconfiguration.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    APP_ORIGIN: z.url().default('http://localhost:4200'),
    /**
     * How many reverse proxies in front of the API are trusted. Empty in
     * development, `1` when nginx is the single edge, as in compose.prod.yaml.
     */
    TRUST_PROXY: trustProxySchema,
    /** Name of the cookie carrying the session token. */
    SESSION_COOKIE_NAME: z.string().min(1).default('wn_session'),
    /** Absolute session lifetime. The database row is the only clock trusted. */
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
    /**
     * How verification links and invitations leave the process. Outside
     * production the only implementation is the in-memory outbox; production
     * has no provider yet and therefore defaults to `none`. Left optional here so
     * a production configuration that predates this variable still loads; the
     * transform at the bottom resolves the value, and the refinement forbids
     * explicitly choosing the outbox in production.
     */
    EMAIL_TRANSPORT: z.enum(['outbox', 'none']).optional(),
    /** How long an email-verification link stays valid. */
    EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(24),
    /** How long a workspace invitation can be accepted. */
    INVITATION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    /**
     * PostgreSQL connection string. The default matches the Docker Compose
     * service and the local-only credentials in `.env.example`, so a fresh clone
     * can start the API against `docker compose up -d` without editing anything.
     * Production must override it.
     */
    DATABASE_URL: z.url().default(DEVELOPMENT_DATABASE_URL),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.APP_ORIGIN.startsWith('https://'), {
    path: ['APP_ORIGIN'],
    message: 'Production requires an https APP_ORIGIN.',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.DATABASE_URL !== DEVELOPMENT_DATABASE_URL, {
    path: ['DATABASE_URL'],
    message: 'Production must set DATABASE_URL; the development default is not allowed.',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.EMAIL_TRANSPORT !== 'outbox', {
    path: ['EMAIL_TRANSPORT'],
    message:
      'EMAIL_TRANSPORT=outbox is not allowed in production: the outbox holds verification links in memory. Leave it unset to disable mail, or configure a real provider.',
  })
  /**
   * Resolves the transport default *after* validation.
   *
   * Fail-closed: a forgotten variable disables mail-dependent features in
   * production instead of quietly capturing links in memory, and a development
   * clone works without editing `.env`. The explicit value is checked above, so
   * the rejection message names the variable the operator actually set.
   */
  .transform((env) => ({
    ...env,
    EMAIL_TRANSPORT: env.EMAIL_TRANSPORT ?? (env.NODE_ENV === 'production' ? 'none' : 'outbox'),
  }));

export type Env = z.infer<typeof envSchema>;

/**
 * Parses and validates environment variables.
 *
 * The process environment is passed in rather than read directly so tests can
 * describe invalid configurations without mutating global state.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'environment';
      return `  - ${path}: ${issue.message}`;
    });

    throw new Error(`Invalid environment configuration:\n${details.join('\n')}`);
  }

  return result.data;
}
