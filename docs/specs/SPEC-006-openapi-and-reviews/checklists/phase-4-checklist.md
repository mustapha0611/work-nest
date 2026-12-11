# Phase 4 checklist

## Files

- [x] Only `docs/reviews/accessibility-M10.md` and files required by accepted findings changed.

## Review content

- [x] Every implemented screen is listed.
- [x] Landmarks, headings, labels, errors, keyboard access, focus, link names, live regions,
      colour-independent status, target size, reflow and reduced motion are covered.
- [x] Findings name the WCAG 2.2 criterion, severity and `file:line` evidence.
- [x] Browser, screen-reader and zoom checks that did not run are marked `NOT RUN`.

## Fixes

- [x] Each fixed finding has a test where behavior is testable.
- [x] No label, heading or keyboard affordance was removed to pass a test.
- [x] No new dependency or UI library was added.

## Validation

- [x] All five validation commands pass — evidence attached.
- [x] Manual keyboard and 320/360px checks are recorded as run or `NOT RUN`.

## Iron rules

- [x] No claim of an unrun browser or assistive-technology pass.
- [x] Design tokens and existing primitives reused.
- [x] No test was weakened.

## Sign-off

- Implementer: orchestrator (2026-12-11)
- Validator: orchestrator — typecheck, lint, test and build passed (2026-12-11)
- Reviewer: orchestrator
- User: pending approval
