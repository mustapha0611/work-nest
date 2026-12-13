# QA guides

Automated tests prove the code does what the tests assert. A QA guide proves a person can use the
feature, including the paths that are awkward to unit-test: browser state, cookies, redirects,
authorization refusals and multi-account flows.

## When to write one

After every significant chunk of implementation — a milestone or a multi-phase feature — before the
phase is approved. A docs-only or one-line fix does not need one. Update the guide when behaviour
changes, and mark stale cases instead of leaving them to rot.

## What goes in it

Start from [`_template.md`](_template.md). A useful guide has:

- prerequisites and exact setup commands;
- test accounts and test data;
- a table of cases with steps and observable expected results;
- negative and authorization cases (401, 403, 404, 409), not only happy paths;
- API checks for cases the UI hides by design;
- accessibility checks;
- an evidence log with date, commit and result;
- known gaps and SKIPs, stated as SKIPs.

## Rules

- Use only the documented development accounts; never paste real credentials.
- Write expected results as something a tester can see or read in a response, not "it works".
- Do not claim a case passed until someone ran it. Unrun cases stay `NOT RUN`.
- A SKIP names what was not run and why; a SKIP is never a PASS.
- Link the guide from the milestone README or learning note that describes the feature.

## Guides

| Guide                                                              | Milestone | Scope                                                           |
| ------------------------------------------------------------------ | --------- | --------------------------------------------------------------- |
| [M5-workspaces.md](M5-workspaces.md)                               | M5        | Workspaces, membership, roles, session and tenant boundaries    |
| [M6-projects.md](M6-projects.md)                                   | M6        | Projects, archive/restore, filters and role visibility          |
| [M7-tasks.md](M7-tasks.md)                                         | M7        | Tasks, filters, inline changes, soft delete, archived projects  |
| [M8-search-pagination.md](M8-search-pagination.md)                 | M8        | Text search, cursor paging, Load more and deferred indexes      |
| [M9-dashboard.md](M9-dashboard.md)                                 | M9        | Workspace counts, overdue rule, recent tasks and exclusions     |
| [M10-openapi-and-reviews.md](M10-openapi-and-reviews.md)           | M10       | OpenAPI contract, docs gate, security and accessibility fixes   |
| [M11-deployment-observability.md](M11-deployment-observability.md) | M11       | Compose stack, images, request ids, load baseline and audits    |
| [M12-e2e-and-ci.md](M12-e2e-and-ci.md)                             | M12       | Browser journeys, disposable databases, CI gate and manual gaps |
