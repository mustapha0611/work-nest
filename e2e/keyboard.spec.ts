import { expect, test } from '@playwright/test';

import { DEMO } from './support/fixtures.js';

/**
 * The sign-in path without a mouse.
 *
 * Tab order and a visible focus ring are easy to break while restyling, and no
 * unit test can see them. This test fails if the ring is suppressed or the form
 * cannot be completed from the keyboard.
 */

test('signs in using only the keyboard', async ({ page }) => {
  await page.goto('/login');

  // Headless Chromium starts with focus in browser chrome, where the first
  // Tabs are not delivered to the page. Clicking the empty brand panel only
  // moves focus into the document; every form interaction below is keyboard.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(DEMO.email);

  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password')).toBeFocused();
  await page.keyboard.type(DEMO.password);

  await page.keyboard.press('Tab');
  const submit = page.getByRole('button', { name: 'Sign in' });
  await expect(submit).toBeFocused();

  const outline = await submit.evaluate((element) => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: style.outlineWidth };
  });

  expect(outline.style).not.toBe('none');
  expect(outline.width).not.toBe('0px');

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Your workspaces' })).toBeVisible();
});
