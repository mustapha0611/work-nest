const MAX_SLUG_LENGTH = 48;
const FALLBACK_SLUG = 'workspace';

/**
 * Turns a workspace name into a URL-safe handle.
 *
 * Everything outside `[a-z0-9]` becomes one hyphen, so punctuation, spaces and
 * accented characters all behave the same way. The result is only a candidate:
 * uniqueness is decided by the database, and the service retries with a suffix
 * when this one is taken.
 */
export function slugify(name: string): string {
  const collapsed = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  // Truncation can land in the middle of a separator, leaving a hyphen at the
  // end; trim it so the pattern `word(-word)*` always holds.
  const truncated = collapsed.slice(0, MAX_SLUG_LENGTH).replace(/-+$/, '');

  return truncated === '' ? FALLBACK_SLUG : truncated;
}

/**
 * Builds an alternative slug when the base is already taken.
 *
 * An empty suffix returns the base unchanged, which keeps the caller free to
 * treat "first attempt" and "retry" as the same code path.
 */
export function slugCandidate(base: string, suffix: string): string {
  return suffix === '' ? base : `${base}-${suffix}`;
}
