/**
 * One email, in the only shape this milestone needs.
 *
 * Plain text only. There is no template engine and no HTML, so a later provider
 * migration cannot change what a message *is* — branding and markup belong to
 * the milestone that adds a real provider, together with the approval it needs.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * The seam between "we decided to send mail" and "something delivers it".
 *
 * `available` exists so a caller can answer `503 EMAIL_UNAVAILABLE` *before*
 * creating a row whose mail can never be delivered. A rejected `send` is the
 * backstop, not the primary check: by the time it rejects, the transaction may
 * already have committed.
 */
export interface EmailTransport {
  readonly available: boolean;
  send(message: EmailMessage): Promise<void>;
}

/**
 * Thrown when no configured transport can deliver.
 *
 * The text is deliberately fixed. An exception travels into logs and possibly an
 * error response, and a verification email contains a token, so recipient,
 * subject and body are never copied into the error.
 */
export class EmailUnavailableError extends Error {
  constructor() {
    super('Email delivery is not configured on this server.');
    this.name = 'EmailUnavailableError';
  }
}
