# Phase 4: Accessibility review and fixes

**Status:** awaiting_approval
**Depends on:** Phase 3 (shared page structure is stable)

## Goal

A written accessibility review checks the implemented screens against WCAG 2.2 AA where code can
prove it. Code-level issues are fixed with tests, and browser/assistive-technology checks are listed
as `NOT RUN` cases for the user instead of being claimed.

## Files

### Create

- `docs/reviews/accessibility-M10.md`

### Modify (only for accepted findings)

- The smallest frontend files a finding requires.
- The matching component specs.

### Do not touch

- The design tokens' visual identity or the product's copy unless a finding requires it.
- Browser automation or new dependencies.

## Requirements

- Review: page language and title, landmarks and heading order, form labels/descriptions/errors,
  keyboard reachability and focus visibility, link names, button semantics, live regions for
  loading/errors, status conveyed by more than colour, target size, zoom/reflow at 320–360px, and
  reduced-motion handling where animation exists.
- Check the shared primitives once (`button`, `badge`, `text-field`, `select-field`) and the composed
  sections (login, workspace list/detail, dashboard, projects, project detail, tasks, diagnostics).
- Record each finding with WCAG success criterion, severity, evidence (`file:line`), impact and fix.
- Fix code-level issues with tests where a test can express the behavior (roles, labels, accessible
  names, focus targets, live regions, heading order). Purely visual checks stay manual.
- Add the unrun browser/screen-reader/zoom cases to the M10 QA guide as `NOT RUN`.

## Acceptance criteria

- [x] The review covers the criteria listed above for every implemented screen.
- [x] Findings name the WCAG criterion and the affected file.
- [x] Fixed findings have a test that would fail again if the regression returned.
- [x] Nothing claims a browser or screen-reader pass that did not run.
- [x] No label, heading or keyboard affordance was removed to satisfy a test.
- [x] All validation commands pass.

## Validation

```text
npm run typecheck
npm run lint
npm test
npm run build
Manual: keyboard tab order and visible focus on each page
Manual: 320px and 360px reflow
```

## Notes for the implementer

- Load `design-system` and use the existing tokens/primitives; do not introduce a UI library.
- Focus visibility and contrast are visual: inspect the CSS and compute contrast ratios for the
  token pairs rather than trusting a screenshot.
- If a finding needs a product decision (for example a colour change), report it instead of
  guessing.
