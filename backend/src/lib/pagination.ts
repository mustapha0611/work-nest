import { z } from 'zod';

/**
 * Query parameters shared by every paged list.
 *
 * `limit` is coerced because Express query strings are always text, then bounded
 * so a client cannot ask for the whole table. `cursor` is the id of the last row
 * the caller already has; it is a position, never a permission.
 */
export const paginationQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Splits `limit + 1` fetched rows into one page plus a cursor.
 *
 * The extra row is how the server learns that another page exists without a
 * second `count` query. The cursor is the last id actually returned, so the next
 * request continues strictly after it.
 */
export function splitPage<T extends { id: string }>(rows: T[], limit: number): Page<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;

  return {
    items,
    nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
  };
}

/**
 * Keyset pagination: "strictly older than this id".
 *
 * Primary keys are UUID v7, so id order is creation order. An `id < cursor`
 * predicate is stable when rows are inserted or deleted between requests, which
 * an offset is not. A cursor from another scope still only moves the window
 * inside the authorised set, because the scope predicate is always present.
 */
export function cursorWhere(cursor: string | undefined): { id?: { lt: string } } {
  return cursor === undefined ? {} : { id: { lt: cursor } };
}
