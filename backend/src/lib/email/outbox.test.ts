import { describe, expect, it } from 'vitest';
import { createOutbox, OUTBOX_CAPACITY } from './outbox.js';

function message(to: string, subject: string) {
  return { to, subject, text: `${subject} body` };
}

describe('createOutbox', () => {
  it('captures messages oldest first, newest last', async () => {
    const outbox = createOutbox();

    await outbox.send(message('first@example.com', 'First'));
    await outbox.send(message('second@example.com', 'Second'));

    const messages = outbox.list();

    expect(messages.map((entry) => entry.subject)).toEqual(['First', 'Second']);
    expect(messages[0]?.to).toBe('first@example.com');
    expect(messages[0]?.text).toBe('First body');
  });

  it('gives every message a unique id and a creation time', async () => {
    const outbox = createOutbox();

    await outbox.send(message('person@example.com', 'One'));
    await outbox.send(message('person@example.com', 'Two'));

    const [first, second] = outbox.list();

    expect(first?.id).toBeTruthy();
    expect(second?.id).toBeTruthy();
    expect(first?.id).not.toBe(second?.id);
    expect(first?.createdAt).toBeInstanceOf(Date);
  });

  it('drops the oldest message once the bound is exceeded', async () => {
    // Pinned so changing the constant cannot silently invalidate the guarantee.
    expect(OUTBOX_CAPACITY).toBe(100);

    const outbox = createOutbox();

    for (let index = 1; index <= OUTBOX_CAPACITY + 5; index += 1) {
      await outbox.send(message('person@example.com', `subject ${index}`));
    }

    const messages = outbox.list();

    expect(messages).toHaveLength(OUTBOX_CAPACITY);
    // The first five were evicted; the sixth is now the oldest.
    expect(messages[0]?.subject).toBe('subject 6');
    expect(messages[messages.length - 1]?.subject).toBe(`subject ${OUTBOX_CAPACITY + 5}`);
  });

  it('filters by recipient, ignoring case and surrounding whitespace', async () => {
    const outbox = createOutbox();

    await outbox.send(message('Alice@Example.com', 'To Alice'));
    await outbox.send(message('bob@example.com', 'To Bob'));

    const alice = outbox.list('  alice@example.com  ');

    expect(alice).toHaveLength(1);
    expect(alice[0]?.subject).toBe('To Alice');
    expect(outbox.list('BOB@EXAMPLE.COM').map((entry) => entry.subject)).toEqual(['To Bob']);
    expect(outbox.list('carol@example.com')).toEqual([]);
  });

  it('treats a blank filter as no filter', async () => {
    const outbox = createOutbox();

    await outbox.send(message('alice@example.com', 'One'));
    await outbox.send(message('bob@example.com', 'Two'));

    expect(outbox.list('   ')).toHaveLength(2);
    expect(outbox.list('')).toHaveLength(2);
  });

  it('clears every captured message', async () => {
    const outbox = createOutbox();

    await outbox.send(message('alice@example.com', 'One'));
    await outbox.send(message('bob@example.com', 'Two'));
    outbox.clear();

    expect(outbox.list()).toEqual([]);

    // Still usable afterwards.
    await outbox.send(message('carol@example.com', 'Three'));
    expect(outbox.list().map((entry) => entry.subject)).toEqual(['Three']);
  });

  it('returns copies that cannot mutate stored messages', async () => {
    const outbox = createOutbox();

    await outbox.send(message('alice@example.com', 'Original'));

    const first = outbox.list()[0];
    const second = outbox.list()[0];

    expect(first).toBeDefined();
    expect(first).not.toBe(second);
    expect(outbox.list()).not.toBe(outbox.list());

    // Bypass `readonly` the way a careless consumer could.
    const mutable = first as unknown as { subject: string; createdAt: Date };
    mutable.subject = 'Tampered';
    mutable.createdAt.setFullYear(1999);

    const stored = outbox.list()[0];
    expect(stored?.subject).toBe('Original');
    expect(stored?.createdAt.getFullYear()).not.toBe(1999);
  });

  it('keeps separate outboxes isolated', async () => {
    const first = createOutbox();
    const second = createOutbox();

    await first.send(message('alice@example.com', 'Only in the first'));

    expect(first.list()).toHaveLength(1);
    expect(second.list()).toEqual([]);
  });
});
