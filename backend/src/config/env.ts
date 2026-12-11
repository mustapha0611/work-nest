import { z } from 'zod';
import { LOG_LEVELS } from '../lib/logger.js';

const DEVELOPMENT_DATABASE_URL =
  'postgresql://worknest:worknest_dev_only@localhost:5432/worknest?schema=public';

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
    /** Name of the cookie carrying the session token. */
    SESSION_COOKIE_NAME: z.string().min(1).default('wn_session'),
    /** Absolute session lifetime. The database row is the only clock trusted. */
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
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
  });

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
