# Accessibility review — M10

**Date:** 2026-12-11
**Scope:** the implemented Angular screens and shared UI primitives at M10.
**Method:** source and template review, WCAG 2.2 AA criteria that code can prove, computed
colour-contrast ratios, and unit tests for the fixes.
**Status:** scoped code-level review. No browser, screen reader, zoom or automated axe run was
performed; those cases are `NOT RUN` in the [M10 QA guide](../qa/M10-openapi-and-reviews.md).

## 1. Screens reviewed

| Screen                   | Components                                                         |
| ------------------------ | ------------------------------------------------------------------ |
| Sign in                  | `login-page`, `text-field`, `button`                               |
| Workspace list           | `workspace-list-page`, `text-field`, `badge`, `button`             |
| Workspace detail         | `workspace-detail-page`, `dashboard-section`, `select-field`       |
| Projects (inside detail) | `project-list-section`, `text-field`, `select-field`, `badge`      |
| Project detail           | `project-detail-page`, `task-list-section`                         |
| Tasks                    | `task-list-section`, `text-field`, `select-field`, `badge`         |
| API status               | `system-status-page`, `badge`, `button`                            |
| Shared                   | `button`, `badge`, `text-field`, `select-field`, global focus rule |

## 2. Criteria checked

| WCAG 2.2 criterion              | Result    | Evidence                                                                     |
| ------------------------------- | --------- | ---------------------------------------------------------------------------- |
| 1.3.1 Info and relationships    | PASS      | `main`, `header`, `section[aria-labelledby]`, `table` with `th scope`, `dl`  |
| 1.4.3 Contrast (minimum)        | PASS      | Ratios in section 3; all text pairs ≥ 4.5:1, borders/focus ≥ 3:1             |
| 1.4.10 Reflow                   | NOT RUN   | CSS reviewed: no fixed page width, tables scroll, grids collapse; no browser |
| 1.4.11 Non-text contrast        | PASS      | Strong border 3.73:1, focus ring 3.69:1 on page, 3.91:1 on surface           |
| 1.4.12 Text spacing             | PASS      | No fixed heights on text blocks; inputs use `min-height`                     |
| 2.1.1 Keyboard                  | PASS      | Native `button`, `input`, `select`, `a`; no custom key handlers              |
| 2.4.1 Bypass blocks             | PASS      | No repeated navigation block precedes the content                            |
| 2.4.2 Page titled               | **FIXED** | Route titles added to every page; test `app.routes.spec.ts`                  |
| 2.4.3 Focus order               | PARTIAL   | DOM order matches visual order; SPA route-change focus is deferred (F3)      |
| 2.4.7 Focus visible             | PASS      | Global `:focus-visible` outline, plus button/input/select rules              |
| 2.5.8 Target size (minimum)     | PASS      | Small button 32 px, inputs/selects 44 px, links inline                       |
| 3.2.1 On focus                  | PASS      | No focus-triggered context change                                            |
| 3.2.2 On input                  | PASS      | Inline selects save data without navigating; no unexpected context change    |
| 3.3.1 Error identification      | PASS      | Field `aria-invalid`, text error, form-level `role="alert"`                  |
| 3.3.2 Labels or instructions    | PASS      | Every field has a visible `<label for>` plus hint text                       |
| 3.3.3 Error suggestion          | PASS      | Messages say what to enter, not only that input is wrong                     |
| 3.3.7 Redundant entry           | PASS      | No multi-step form                                                           |
| 3.3.8 Accessible authentication | PASS      | No cognitive test; `autocomplete="username"` / `"current-password"`          |
| 4.1.2 Name, role, value         | PASS      | Native controls; `aria-label` on icon-less row actions names the member      |
| 4.1.3 Status messages           | **FIXED** | Confirmations and empty states use `role="status"`; task count is live       |

## 3. Colour contrast (computed, not estimated)

Relative-luminance ratios against the token's actual background:

| Pair                                 | Ratio | Threshold | Use                      |
| ------------------------------------ | ----- | --------- | ------------------------ |
| text `#1f1b17` on surface `#ffffff`  | 17.11 | 4.5       | Body text                |
| muted `#6e655a` on surface `#ffffff` | 5.72  | 4.5       | Secondary text           |
| muted on page `#faf8f4`              | 5.39  | 4.5       | Secondary text on page   |
| white on primary `#0f5f57`           | 7.51  | 4.5       | Primary button           |
| white on primary-hover `#0b4a44`     | 10.11 | 4.5       | Primary hover            |
| focus ring `#2f8f82` on page         | 3.69  | 3.0       | Focus indicator          |
| focus ring on surface                | 3.91  | 3.0       | Focus indicator on cards |
| strong border `#8c8377` on surface   | 3.73  | 3.0       | Input border             |
| white on danger `#b42318`            | 6.57  | 4.5       | Danger button            |
| accent text `#8f4e14` on page        | 6.06  | 4.5       | Small accent text        |
| accent `#bc6c25` on page             | 3.73  | 3.0       | Large text/graphics only |

Status badge pairs: neutral 8.25, info 8.27, success 8.15, warning 8.53, danger 7.27. All exceed
4.5:1, so the 12 px badge text is safe.

`--wn-color-accent` is only used as a decorative token; a repository search found no small-text use.
The token comment's measured ratios are slightly stale (accent 3.73 not 3.95, accent-text 6.06 not
6.43), but the difference does not cross a threshold; the comments will be corrected with the next
token change rather than rewriting the palette for cosmetics.

## 4. Findings

| ID     | WCAG   | Severity | Finding                                                          | Status    |
| ------ | ------ | -------- | ---------------------------------------------------------------- | --------- |
| A11Y-1 | 2.4.2  | Medium   | Every SPA route shared the document title "WorkNest"             | **Fixed** |
| A11Y-2 | 4.1.3  | Low      | Confirmation prompts and empty states appeared silently          | **Fixed** |
| A11Y-3 | 4.1.3  | Low      | The task count changed without being announced                   | **Fixed** |
| A11Y-4 | 2.4.3  | Low      | Focus is not moved after client-side navigation                  | Deferred  |
| A11Y-5 | 4.1.3  | Info     | A submit button is disabled while its request is in flight       | Accepted  |
| A11Y-6 | 1.4.10 | Info     | Table scroll and 320 px reflow are CSS-reasoned, not browser-run | NOT RUN   |

### A11Y-1 — Pages shared one title (fixed)

**Evidence.** `frontend/src/index.html` declares `<title>WorkNest</title>`. `app.routes.ts` had no
`title`, so Angular never replaced it. A screen-reader user switching views heard the same document
title, and browser tabs were indistinguishable (WCAG 2.4.2, Level A).

**Fix.** Each page route now declares a title: `Sign in · WorkNest`, `Workspaces · WorkNest`,
`Workspace · WorkNest`, `Project · WorkNest`, `API status · WorkNest`. Angular's default title
strategy writes it to `document.title` on navigation. `app.routes.spec.ts` fails if a page route is
added without a title.

**Residual.** The workspace and project details use a generic noun rather than the record's name.
Setting the loaded name would be nicer; it is a small enhancement, not a criterion failure.

### A11Y-2 — Confirmation prompts and empty states appeared silently (fixed)

**Evidence.** Removing a member, archiving a project, deleting a task, and the "no workspaces /
projects / tasks" states inserted visible text with no live region. A sighted user sees the change;
a screen-reader user may hear nothing, because focus stays on the button and the new text is not
announced (WCAG 4.1.3, Level AA).

**Fix.** The three confirmation prompts and four empty states now carry `role="status"`, which is a
polite live region. Existing loading and error regions already used `role="status"`/`role="alert"`.
Component specs assert the role on the rendered element, so removing it fails the suite.

**Why not `role="alert"`.** These are expected, non-urgent state changes. Assertive announcements
would interrupt the user mid-sentence; `status` is the correct politeness.

### A11Y-3 — The task count changed without announcement (fixed)

**Evidence.** `task-list-section.html` renders "12 tasks" and hides it while loading. Filtering or
paging changes the number, but it was plain text.

**Fix.** The count is now `role="status"` with `aria-atomic="true"`, so the whole phrase is read
when it changes rather than a diff. The search field is debounced, which keeps announcements from
firing on every keystroke.

### A11Y-4 — Focus is not moved after navigation (deferred)

**Impact.** Activating a workspace link removes the focused element; focus falls back to `<body>`.
Keyboard users must tab through the header again, and screen-reader users are not told that the view
changed. This is a well-known SPA issue and a usability barrier, although WCAG 2.4.3 is about focus
order rather than focus management per se.

**Why deferred.** The safe fix is a route-change focus target (the `main` landmark or its `h1`) with
`tabindex="-1"`, announced once per navigation. Doing it badly is worse than not doing it: focusing
on every navigation, including the initial load, can interrupt the page announcement. It needs a
manual keyboard/screen-reader pass to tune, which this milestone does not include.

**Trigger:** the first manual keyboard/screen-reader QA pass, or a user report. The fix belongs with
that pass, not with a blind code change.

### A11Y-5 — Submit buttons disable while in flight (accepted)

A focused button that becomes `disabled` can lose focus in some browsers, and its new label
("Signing in…") is not guaranteed to be announced. Disabling is still the right guard against double
submission. A future refinement is `aria-busy` plus a separate polite status line, but it is not a
failure of the current markup: the request is short, and errors are announced.

### A11Y-6 — Reflow and table scrolling are not browser-verified (NOT RUN)

The CSS was inspected: no fixed page width, a single-column breakpoint at 640 px, `minmax(9rem, 1fr)`
grids that collapse to one column, and a horizontally scrollable member table with an accessible name
and `tabindex="0"`. That reasoning is not the same as a 320 px / 400% zoom check. It is listed as
`NOT RUN`, not claimed as a pass.

## 5. Things that were already right

- One `<h1>` per view, headings in order, sections named with `aria-labelledby`.
- Native controls only; no `div` buttons or custom select widgets.
- Labels are real `<label for>` elements; hints and errors are wired with `aria-describedby`.
- Errors use `role="alert"`, `aria-invalid`, and text that says what to fix.
- Status is never colour-only: every badge carries a word, and overdue tasks say "Overdue".
- `prefers-reduced-motion` removes the button transition; the remaining transitions only animate
  colour, not position.
- The member table has column and row headers, an accessible name, and a keyboard-scrollable wrapper.
- Decorative brand copy is hidden at the small breakpoint only after its message is repeated in the
  form heading.

## 6. Limitations

- No automated axe/Lighthouse scan; no browser automation dependency was approved.
- No NVDA, JAWS, VoiceOver or TalkBack session.
- No 320 px, 400% zoom, high-contrast or forced-colours check.
- Contrast was computed from tokens; it does not account for OS-level colour filters or user
  stylesheets.

These are listed as `NOT RUN` cases in the QA guide so the gap is visible rather than implied.
