# 12 — Exercises

These follow [12-openapi-and-reviews.md](12-openapi-and-reviews.md). Work in a scratch branch and undo
the experiments afterwards; nothing here is a required feature.

## 1. Read the contract before the code

Start the API and fetch the document:

```powershell
npm run dev:backend
Invoke-RestMethod http://localhost:3000/api/openapi.json | ConvertTo-Json -Depth 20
```

Answer from the JSON alone, without opening a route file:

- How many operations are there?
- Which operations declare `security: [{ sessionCookie: [] }]`?
- What does `GET /workspaces/{workspaceId}/projects` accept for `status`, and what is the default?
- Which response schema would a `201` login create use?

Then open the matching `paths/*.ts` file and check whether you were right. The gap between "what the
document says" and "what you inferred" is exactly the gap a generated client would trip on.

## 2. Add an operation and watch the test fail

Add a trivial new route under `/api`, for example `GET /api/ping` that returns `{ data: { pong: true } }`.
Do **not** touch `backend/src/openapi/`.

Run:

```powershell
npx vitest run src/openapi/openapi.test.ts
```

Which assertion fails, and does it tell you what is missing? Now register the path in
`backend/src/openapi/paths/health.ts` but leave `EXPECTED_OPERATIONS` alone. Re-run.

Explain why the test compares both directions instead of only checking that every expected operation is
present.

## 3. Break the security scheme

In `registry.ts`, temporarily hard-code the cookie name as `'wn_session'` instead of using
`env.SESSION_COOKIE_NAME`. Then build an app whose `SESSION_COOKIE_NAME` is `'other_session'`.

- Does any existing test fail? If not, why not?
- What would a client reading the document send, and what would the server accept?
- Write the smallest test that would have caught this.

This is the difference between "the code reads configuration" and "the code proves it reads
configuration".

## 4. Make the production gate lie

Remove the `NODE_ENV !== 'production'` condition in `docs-router.ts`. Run the openapi test.

Which case fails? Then try the opposite: keep the condition but change it to
`NODE_ENV === 'development'`. Would `/api/docs` still work in `test`? Is that the behaviour you want?

## 5. Response schema drift

Add a field to the project DTO in `modules/projects/projects.service.ts` (for example `taskCount`) and
return it. Do not update the OpenAPI schema.

- Do the existing tests fail?
- If not, what would a client generated from the document miss?
- Add an assertion to `openapi.test.ts` that would catch the next omission, and explain why you chose
  that field.

This exercise shows the real cost of hand-written response schemas: the contract is only as strong as
the fields you pin.

## 6. Review a finding, not a fix

Open `docs/reviews/security-M10.md` and read F3 (trusted proxy) and F4 (in-memory rate limits). Both
are deferred.

- What evidence would justify fixing each now rather than later?
- Why is `app.set('trust proxy', true)` worse than doing nothing?
- If the API were deployed behind a single Nginx proxy tomorrow, which of the two would you fix first,
  and why?

There is no single correct answer. The goal is to practise carrying a finding from "known" to
"triggered".

## 7. Review the reviewers

Open `docs/reviews/accessibility-M10.md` and `docs/qa/M10-openapi-and-reviews.md`.

- Find one criterion marked `PASS` and one marked `NOT RUN`. What is the difference in evidence
  between them?
- Pick a `PASS` that you think is overclaimed. Try to construct a realistic user for whom it fails.
- Why does the guide say a `SKIP` is never a `PASS`?

## 8. Keyboard and title pass

With the app running:

1. Sign in and move between every page using only Tab, Shift+Tab, Enter and Space.
2. Watch `document.title` change after each navigation. Read it aloud as a screen reader would.
3. Remove a member and delete a task. Is the confirmation text announced, or only visible?
4. At 320 px width (or 400% zoom), can you still reach every control?

Record what you actually observed. Anything you could not test is `NOT RUN`, not "fine".

## 9. Write the next QA case

The M10 guide has a `NOT RUN` case for a browser CSRF attempt. Write the exact steps a tester would
follow, the observable result that would prove the cookie is `SameSite`-protected, and what result
would indicate a problem. Do not run it; just make the case runnable by someone else.

## 10. Audit the contract for secrets

Search the generated JSON for anything that should not be there:

```powershell
$doc = Invoke-RestMethod http://localhost:3000/api/openapi.json | ConvertTo-Json -Depth 30
$doc | Select-String -Pattern 'passwordHash|sessionToken|wn_session=' -AllMatches
```

No matches is the expected result. Then explain why "the test already checks this" is still not enough:
what class of secret could be added to a schema without the test noticing?
