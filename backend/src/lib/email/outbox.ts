import { randomUUID } from 'node:crypto';
import type { EmailMessage, EmailTransport } from './transport.js';

/**
 * One captured message.
 *
 * `createdAt` is stamped by the outbox, not by the caller: the transport reports
 * when it received the message, and a caller-supplied clock would let two
 * messages share a timestamp by accident.
 */
export interface OutboxMessage {
  readonly id: string;
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly createdAt: Date;
}

/**
 * An in-memory outbox.
 *
 * It is a transport, so it can stand in wherever a real provider will later be
 * used. It is also a development tool: `list` is how the development route and
 * the E2E suite read a verification link without a mail server.
 */
export interface Outbox extends EmailTransport {
  readonly available: true;
  /** Messages oldest first, so "newest last" matches how they arrive. */
  list(to?: string): OutboxMessage[];
  clear(): void;
}

/**
 * Hard bound.
 *
 * A development server can run for days while mail is sent; an unbounded array
 * is a slow leak with no upside. The most recent messages are the ones anyone
 * debugging a flow is looking for, so the oldest is what gets dropped.
 */
export const OUTBOX_CAPACITY = 100;

/**
 * Trimmed and lower-cased, the same normalisation the API applies to email
 * addresses before storing them. An empty result means "no filter" rather than
 * "match nothing", so a blank query parameter behaves like no parameter.
 */
function normalizeAddress(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  return normalized === '' ? undefined : normalized;
}

/**
 * Builds an outbox owned by its caller.
 *
 * Deliberately not a module-level singleton: two tests, or two app instances in
 * one process, must not see each other's mail.
 */
export function createOutbox(): Outbox {
  const messages: OutboxMessage[] = [];

  /** Copies, so a caller cannot reach into stored state and rewrite history. */
  const copy = (message: OutboxMessage): OutboxMessage => ({
    id: message.id,
    to: message.to,
    subject: message.subject,
    text: message.text,
    createdAt: new Date(message.createdAt),
  });

  return {
    available: true,

    /**
     * Cannot fail, but returns the promise a real provider will return so call
     * sites are written once. Not `async`: there is nothing here to await, and
     * an `async` with no `await` hides that.
     */
    send(message: EmailMessage): Promise<void> {
      messages.push({
        // A v4 id is enough here: this identifier never leaves the process, and
        // sortability is irrelevant for an append-only array.
        id: randomUUID(),
        to: message.to,
        subject: message.subject,
        text: message.text,
        createdAt: new Date(),
      });

      if (messages.length > OUTBOX_CAPACITY) {
        messages.shift();
      }

      return Promise.resolve();
    },

    list(to?: string): OutboxMessage[] {
      const filter = normalizeAddress(to);

      const matching =
        filter === undefined
          ? messages
          : messages.filter((message) => normalizeAddress(message.to) === filter);

      return matching.map(copy);
    },

    clear(): void {
      messages.length = 0;
    },
  };
}
