import { describe, expect, it } from 'vitest';
import { slugCandidate, slugify } from './slug.js';

describe('slugify', () => {
  it('lower-cases and joins words with single hyphens', () => {
    expect(slugify('Acme Corp')).toBe('acme-corp');
    expect(slugify('  Product   Team  ')).toBe('product-team');
  });

  it('collapses every run of non-alphanumeric characters into one hyphen', () => {
    expect(slugify('Hello,   World!!')).toBe('hello-world');
    expect(slugify('one__two--three')).toBe('one-two-three');
  });

  it('drops characters outside a-z and 0-9', () => {
    expect(slugify('Café Déjà Vu')).toBe('caf-d-j-vu');
  });

  it('trims leading and trailing hyphens', () => {
    expect(slugify('--already-padded--')).toBe('already-padded');
    expect(slugify('!!!launch!!!')).toBe('launch');
  });

  it('truncates to 48 characters and trims a hyphen left by the cut', () => {
    expect(slugify('a'.repeat(60))).toBe('a'.repeat(48));

    // 47 a's, a separator, then more text: the cut lands on the separator.
    expect(slugify(`${'a'.repeat(47)} tail`)).toBe('a'.repeat(47));
  });

  it('falls back to "workspace" when nothing usable is left', () => {
    expect(slugify('')).toBe('workspace');
    expect(slugify('   ')).toBe('workspace');
    expect(slugify('---')).toBe('workspace');
    expect(slugify('日本語')).toBe('workspace');
  });
});

describe('slugCandidate', () => {
  it('appends the suffix with a hyphen', () => {
    expect(slugCandidate('acme', 'a1b2c3')).toBe('acme-a1b2c3');
  });

  it('returns the base unchanged when there is no suffix', () => {
    expect(slugCandidate('acme', '')).toBe('acme');
  });
});
