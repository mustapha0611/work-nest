import type { Env } from '../../config/env.js';
import { createOutbox, type Outbox } from './outbox.js';
import { EmailUnavailableError, type EmailMessage } from './transport.js';

/**
 * What the rest of the backend hands mail to.
 *
 * `available` describes the *service*, decided at startup from configuration, so
 * a route can refuse with `503 EMAIL_UNAVAILABLE` before writing a row whose
 * mail can never be delivered. `outbox` is non-null only while the in-memory
 * transport is active; it is the development window into what was sent. Nothing
 * exposes it over HTTP yet, and production can never select it (env.ts rejects
 * `EMAIL_TRANSPORT=outbox` there).
 */
export interface EmailService {
  readonly available: boolean;
  readonly outbox: Outbox | null;
  send(message: EmailMessage): Promise<void>;
}

/**
 * Builds the email service for one app instance.
 *
 * The production default (`none`) is resolved by env.ts, not here: one place
 * decides that a forgotten variable disables mail instead of capturing links in
 * memory. This function only maps a validated value to an implementation, and
 * each call creates its own outbox so tests do not share state.
 */
export function createEmailService(env: Env): EmailService {
  if (env.NODE_ENV === 'production' && env.EMAIL_TRANSPORT === 'outbox') {
    // Defence in depth: `loadEnv` already rejects this combination. The type is
    // structural, so a future script that builds an Env by hand must not be able
    // to capture production verification links in memory.
    throw new Error('Refusing to use the in-memory email outbox in production.');
  }

  if (env.EMAIL_TRANSPORT === 'outbox') {
    const outbox = createOutbox();

    return {
      available: outbox.available,
      outbox,
      send: (message) => outbox.send(message),
    };
  }

  return {
    available: false,
    outbox: null,
    // The message is dropped, not queued: an unavailable transport that retained
    // mail would look like an outbox and mislead a caller whose response was 503
    // into believing the message is waiting to be delivered.
    send: () => Promise.reject(new EmailUnavailableError()),
  };
}
