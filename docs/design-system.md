# WorkNest Design System

## Status

M10. The token layer lives in `frontend/src/styles/tokens.css`, and the primitives live in
`frontend/src/app/shared/ui/`:

- `button[wn-button]` — primary, secondary, ghost and danger actions.
- `span[wn-badge]` — short status labels.
- `wn-text-field` — a labelled input that works with Angular reactive forms.
- `wn-select-field` — a labelled native `<select>` for small local choices.

The login screen, the workspace list and detail pages, the dashboard section, the projects section,
the project detail page, its tasks section and the diagnostics page compose these primitives. New
primitives are added when a milestone needs them, not up front.

## Projects section

The projects section is a feature composition, not a new primitive: a header with a search field and
the status filter, an optional create form, and a list of project cards. Each card uses the badge for
`Active`/`Archived` and a text link for the project name. Archive and restore are `danger`/`secondary`
buttons with an inline confirmation, matching the member-removal pattern; the label always names the
action so colour is never the only signal. Plain members see the search, filter and cards but no form
or action buttons.

- Search is a `wn-text-field` labelled **Search projects**, not a new component. It debounces for
  300 ms before requesting and resets the cursor, so typing does not fire one request per keystroke.
- **Load more projects** is a `secondary` button shown only while `nextCursor` is set. It is disabled
  while the next page loads, and a polite status announces the wait. The button disappears on the last
  page, so the list never shows a dead control.
- Empty copy distinguishes "no projects yet" from "no projects match your search".

## Tasks section

The tasks section is another feature composition on the project detail page. It is a header with a
count, a search field, three filter selects (status, priority, assignee), an optional create form, and
a list of task cards.

- Search is the same debounced `wn-text-field` pattern as projects and matches title or description.
- **Load more tasks** appends the next page, is disabled while loading, announces the wait politely,
  and disappears when `nextCursor` is `null`.
- The header count shows the loaded rows and adds `+` while another page exists, so it never implies
  that a truncated list is the whole set.

- Each card shows the title, a status badge, an `Overdue` danger badge when a due date has passed and
  the task is not done, the description, and a meta line with assignee, due date and creator.
- Status and priority are changed inline with `wn-select-field`, which keeps the list scannable and
  avoids a modal for the most common edit.
- Delete is a `secondary` button that opens an inline confirmation with a `danger` confirm and a
  cancel, matching project archive and member removal. The label always names the action.
- An archived project renders the same list read-only: no create form, no inline selects, no delete,
  plus a muted notice explaining why.
- Filters are selects rather than free text so an unknown value cannot be typed; the component still
  narrows the emitted string before sending it.
- Members see the create form and inline controls but never delete; the API re-checks the role.

## Dashboard section

The dashboard is the first section on the workspace detail page. It is a feature composition, not a
new primitive: an **Overview** heading, two labelled stat groups and a recent-task list.

- **Projects** group: active and archived project cards.
- **Tasks** group: to do, in progress, done and overdue cards. Overdue uses the danger background and
  border, and its label says **Overdue**, so the colour is reinforcement rather than the only signal.
- Each card is a `<li>` with a large value and a text label. Six small cards wrap on narrow screens
  (`minmax(8rem, 1fr)`), so the page never scrolls horizontally at 360px.
- **Recent tasks** lists at most five rows. A row shows the title as a project link, a status badge,
  a danger **Overdue** badge when the same UTC rule applies, and a meta line with project name,
  priority, optional due date and assignee.
- The section owns its request: a polite status while loading, an alert with **Try again** on failure,
  and **No tasks in active projects yet.** inside an otherwise visible set of counts.
- The UI mirrors the API's overdue rule for the row badge. The count itself always comes from the
  server; the client does not recount.

## Accessibility patterns (M10)

The M10 review fixed three code-level gaps and confirmed the rest of the patterns below. The full
findings and their status are in [the accessibility review](reviews/accessibility-M10.md); the browser
and screen-reader checks are `NOT RUN` in the [M10 QA guide](qa/M10-openapi-and-reviews.md).

- **Every page route declares a title** in `app.routes.ts` (`Sign in · WorkNest`,
  `Workspaces · WorkNest`, …). Angular's default title strategy writes it to `document.title` on
  navigation. `app.routes.spec.ts` fails if a page route is added without one.
- **State changes that appear in place use a live region.** Loading text is `role="status"`; form and
  page errors are `role="alert"`; confirmation prompts (remove a member, archive a project, delete a
  task) and empty states are `role="status"`. They are expected changes, so polite is the right
  politeness. Do not wrap an error in `status`; it needs `alert`.
- **The task count is a live region** with `aria-atomic="true"`, so a filter or page change announces
  the whole phrase ("3 tasks") rather than a diff.
- **Status is never colour-only.** Badges always carry a word, and an overdue task says _Overdue_.
- **Focus is visible** through the global `:focus-visible` outline and per-control border rules.
- **Transitions animate colour only**, and `prefers-reduced-motion` removes the button transition.

Focus is not moved after client-side navigation yet. That is A11Y-4, deliberately deferred until a
manual keyboard and screen-reader pass can tune it.

## Principles

- Clear, calm, professional SaaS dashboard.
- Consistent spacing, typography, colors, and component behavior.
- Responsive from mobile through desktop.
- Accessible semantic HTML, labels, keyboard support, visible focus, and sufficient contrast.
- Reuse existing tokens/components rather than introducing one-off styles.

## Token groups

All are implemented in `tokens.css` as CSS custom properties:

- Color: brand, text, muted text, surface, background, border, success, warning, danger, info.
- Typography: font family, heading scale, body, labels, helper text.
- Spacing: a 4px-based scale.
- Shape: border widths and radii.
- Elevation: three shadow levels.
- Motion: two durations and one easing curve.
- Breakpoints: documented values; media queries must use literals because CSS cannot read custom
  properties inside `@media`.

Components use **semantic** tokens (`--wn-color-primary`, `--wn-space-4`) and never primitive ones
(`--wn-teal-700`). A rebrand or dark theme should be a change to `tokens.css`, not a search across
components.

## Components

### Button

Attribute selector so the native `<button>` keeps form submission, `disabled`, keyboard activation and
screen-reader semantics.

```html
<button wn-button>Save</button>
<button wn-button variant="secondary" (click)="cancel()">Cancel</button>
<button wn-button variant="danger" [disabled]="deleting()">Delete</button>
```

- Variants: `primary` (one per region), `secondary`, `ghost` (dense UI), `danger` (always paired with
  confirmation).
- Sizes: `md` (default), `sm`.
- Disabled state is native; loading state is the consumer's responsibility (disable + change label).

### Badge

Tones: `neutral`, `info`, `success`, `warning`, `danger`. The label text always carries the meaning;
tone is reinforcement, never the only signal.

```html
<span wn-badge tone="success">API online</span>
```

### Text field

Wraps a native input with a generated id, label association, hint, error message and
`aria-describedby` wiring. It implements `ControlValueAccessor`, so `formControlName` and
`[(ngModel)]` work directly.

| Input          | Type                                | Default | Purpose                                             |
| -------------- | ----------------------------------- | ------- | --------------------------------------------------- |
| `label`        | `string` (required)                 | —       | Visible label, associated via `for`/`id`.           |
| `type`         | `text \| email \| password \| date` | `text`  | Native input type.                                  |
| `autocomplete` | `string`                            | `off`   | Password-manager and browser autofill hint.         |
| `hint`         | `string \| null`                    | `null`  | Helper text, also referenced by `aria-describedby`. |
| `error`        | `string \| null`                    | `null`  | Error text; sets `aria-invalid` and `role="alert"`. |
| `required`     | `boolean`                           | `false` | Adds a visual asterisk and `aria-required`.         |

```html
<wn-text-field
  formControlName="email"
  label="Email"
  type="email"
  autocomplete="username"
  [required]="true"
  [error]="emailError()"
/>
```

Rules:

- The consumer decides **when** an error is shown (for example after blur or submit) and passes the
  message in. The field owns the markup, not the validation policy.
- Errors are announced with `role="alert"`; do not duplicate the same message in a separate live
  region.
- Do not set the native `required` attribute as well: it triggers browser validation bubbles that
  bypass the inline error pattern.
- The password field does not implement a show/hide toggle yet. If one is added, it needs its own
  accessible name and `aria-pressed` state.

### Select field

Wraps a native `<select>` with a visible label, hint, error message and `aria-describedby` wiring.
It is deliberately a plain input/output component rather than a `ControlValueAccessor`: current uses
are small local choices (a role in a table row), where a `FormGroup` adds ceremony without buying
validation. The native element keeps keyboard behaviour, screen-reader semantics and form
submission.

| Input          | Type                      | Default | Purpose                                             |
| -------------- | ------------------------- | ------- | --------------------------------------------------- |
| `id`           | `string` (required)       | —       | Ties the label and help text to the control.        |
| `label`        | `string` (required)       | —       | Visible label, associated via `for`/`id`.           |
| `options`      | `readonly SelectOption[]` | —       | `{ value, label }` pairs rendered in order.         |
| `value`        | `string`                  | `''`    | Currently selected option value.                    |
| `hint`         | `string \| null`          | `null`  | Helper text, also referenced by `aria-describedby`. |
| `errorMessage` | `string \| null`          | `null`  | Error text; sets `aria-invalid` and `role="alert"`. |
| `disabled`     | `boolean`                 | `false` | Disables the native select.                         |

Output: `valueChange: string` on `change`.

```html
<wn-select-field
  id="add-member-role"
  label="Role"
  hint="What they may do"
  [options]="roleOptions()"
  [value]="role()"
  [disabled]="saving()"
  (valueChange)="setRole($event)"
/>
```

Rules:

- The selected option is set with `[selected]` on each `<option>`, not `[value]` on the `<select>`:
  Angular applies the property binding before the child options exist, which would silently reset the
  value to the first option. Because `value` is an input, a parent that rolls an optimistic change back
  re-renders the options and the native selection follows.
- The consumer narrows the emitted string (`valueChange` is always `string`) before trusting it; it
  comes from the DOM and may not match the known option set.
- `disabled` is for short-lived pending states. Hide the control instead when the caller may never
  use it.
- Errors use the same markup and `role="alert"` pattern as the text field, so a form can mix both
  without restyling.

States: default, hover, focus-visible (global ring), disabled, invalid (`aria-invalid="true"`),
with hint, with error.

## Component checklist

- Clear purpose and API.
- Consistent variants and sizes.
- Loading/disabled states where applicable.
- Keyboard interaction and visible focus.
- Accessible names and semantic markup.
- Responsive behavior.
- Examples/usage guidance for non-obvious components.

## File convention

- Tokens/global styles: `frontend/src/styles/`.
- Generic reusable UI: `frontend/src/app/shared/ui/`.
- Product-specific compositions: `frontend/src/app/features/<feature>/`.
- App-wide state and HTTP boundaries: `frontend/src/app/core/`.
