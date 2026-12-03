# 10 — Search and cursor pagination

M8 replaces "return up to 100 rows" with a real page contract on both lists. The interesting parts are
not the SQL syntax; they are why an offset is the wrong cursor, why the server fetches one extra row,
and how the Angular sections keep a loaded window stable while rows change underneath them.

## A list needs a stable order before it needs a page

Paging means "give me the next slice". That only works if the rows have a total order that does not
change between requests. Both lists now order by primary key:

```ts
orderBy: { id: 'desc' },
take: page.limit + 1,
```

Primary keys are UUID v7 (the Prisma schema defaults to `uuid(7)`). A v7 id embeds a millisecond
timestamp at the front, so sorting ids descending is sorting creation time descending. The previous
`createdAt desc` looked equivalent but could tie: two rows created in the same millisecond have no
defined relative order, so a page boundary could repeat or skip one of them. `id` is unique, so it
cannot tie.

## Offset versus keyset

An offset says "skip the first N rows":

```sql
SELECT ... ORDER BY id DESC OFFSET 20 LIMIT 20;
```

It is simple, and it is wrong as soon as the list changes. Suppose page one shows rows 1–20, then
somebody inserts a new newest row. Page two with `OFFSET 20` now starts one row later: the row that
was 20th appears again, and the list looks duplicated. A delete has the mirror problem: one row is
skipped entirely.

A keyset cursor says "strictly older than this id":

```ts
where: { ...scope, ...cursorWhere(cursor) }, // { id: { lt: cursor } }
```

The position is a value in the data, not a count of rows before it. Inserts above the cursor do not
move the boundary, and deletes cannot shift it. That is also why the API returns an opaque cursor
instead of a page number.

## `limit + 1` is how you know there is a next page

A page response has to answer two questions: which rows are in this page, and does another page exist?
A `count(*)` query answers the second, but it scans the whole filtered set on every request. The cheap
trick is to ask for one row more than needed:

```ts
const rows = await prisma.project.findMany({ where, orderBy: { id: 'desc' }, take: limit + 1 });
const { items, nextCursor } = splitPage(rows, limit);
```

If `rows.length > limit`, another page exists and the last **returned** item's id becomes the cursor.
The extra row is discarded; it is proof, not content. `nextCursor` is `null` on the last page, which is
the client's signal to hide **Load more**.

## The cursor is a position, never a permission

It is tempting to treat a cursor as trusted because it is just an id. It is untrusted input like any
other query parameter:

- it is validated as a UUID, so a malformed value is `400`, not a database error;
- the workspace/project scope is applied in the same `where`, so a cursor from another tenant only
  moves the window inside rows the caller may already read;
- an id that does not exist is just a position: the query returns the rows older than it (or none).

The order of the predicates matters conceptually even though SQL does not care: scope first, filters
and search second, cursor last. Each step can only remove rows from the authorised set.

## Search is `ILIKE` until measurement says otherwise

`q` is trimmed to 1–100 characters and compiled with Prisma's `contains` plus `mode: 'insensitive'`:

```ts
{
  OR: [
    { name: { contains: q, mode: 'insensitive' } },
    { description: { contains: q, mode: 'insensitive' } },
  ],
}
```

On PostgreSQL that is `ILIKE '%q%'`. A leading wildcard cannot use a btree index, so the database
narrows by workspace/project first and then checks the text. For a small team that is fast and simple.
The alternative is a `pg_trgm` GIN index, which adds an extension, an index, and migration cost. It is
a **Later** step: add it when a real query is measured as slow, not because a wildcard "might" be slow.
The architecture note records the same decision.

## The Angular side: debounce, reset, append

The API contract is only half of pagination. The section has to avoid firing a request per keystroke
and has to keep the loaded window coherent.

**Debounce.** A `FormControl` emits on every input event. `debounceTime(300)` waits for a pause, and
`distinctUntilChanged()` drops a repeated value. `takeUntilDestroyed` stops the subscription when the
component is destroyed:

```ts
this.search.valueChanges
  .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
  .subscribe((value) => {
    const term = value.trim();
    if (term === this.searchTerm()) return;
    this.searchTerm.set(term);
    this.load(); // resets the cursor
  });
```

Trimming before comparing means typing a trailing space does not trigger a second identical request.

**Reset on filter or search change.** A new query means the old cursor points into a different result
set. `load()` always starts at `cursor = null` and replaces the rows. The same rule applies when the
person creates a row: filters and search are cleared first, because a new active/TODO row would
otherwise be hidden by the very filter that was on screen.

**Append on Load more.** The next request sends `cursor = nextCursor`, and the result is appended, not
replaced:

```ts
this.projects.update((current) => [...current, ...page.projects]);
this.nextCursor.set(page.nextCursor);
```

The button is hidden whenever `nextCursor()` is `null`, so there is no page to request twice.

**Keep the loaded window after a mutation.** If a person loaded 40 rows and archives one, jumping back
to the first 20 is disorienting. The sections rebuild the window with one request whose `limit` is the
number of rows currently on screen (at least one page, at most the server's 100 cap):

```ts
const limit = Math.min(100, Math.max(PAGE_SIZE, this.projects().length));
```

That is honest for the common case and has a documented edge: a window larger than 100 shrinks to 100
because the API refuses a bigger page. Rebuilding an arbitrarily large window would need several
sequential requests; that complexity is deferred until someone actually pages that far.

## Search and filters are the same kind of narrowing

There is no separate authorisation path for search. The scope is already in the `where`, and `q` is one
more `AND` predicate. A project search can therefore never reveal another workspace's project, and a
task search can never reveal another project's task. The database tests assert this directly rather
than trusting the UI to keep the ids straight.

## What to remember

- A cursor is a **value in the data**, not a row offset; keyset paging stays correct under inserts and
  deletes.
- Order by a unique column (`id`), not a timestamp that can tie.
- Fetch `limit + 1` to learn whether another page exists without a `count` query.
- Validate `limit`, `cursor` and `q` at the boundary, and keep the scope predicate first.
- `contains` + `mode: 'insensitive'` is simple and index-unfriendly; add a trigram index only with
  measured evidence.
- Debounce search, reset the cursor on every new query, append on Load more, and rebuild the loaded
  window after a mutation.
- Empty copy should say whether the list is empty or the search found nothing.
