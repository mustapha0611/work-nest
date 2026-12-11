import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';

/**
 * A single-page app still has pages: WCAG 2.4.2 asks each view to have a
 * descriptive title, and Angular's default title strategy writes a route's
 * `title` into `document.title` on navigation. Keeping the declaration here
 * makes a missing title a failing test rather than a silent accessibility gap.
 */
describe('route titles', () => {
  it('declares a descriptive document title for every page route', () => {
    const pages = routes.filter((route) => route.path !== '**');

    expect(pages.length).toBeGreaterThan(0);

    for (const route of pages) {
      expect(route.title, `route "${route.path}"`).toMatch(/^.+ · WorkNest$/);
    }
  });
});
