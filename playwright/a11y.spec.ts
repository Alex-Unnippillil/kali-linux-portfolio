import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Maximum allowed accessibility violations by impact level
const thresholds: Record<string, number> = {
  critical: 0,
  serious: 0,
  // Allow a limited number of moderate/minor issues until they are fixed
  moderate: 10,
  minor: 50,
};

const urls = [
  '/',
  '/?app=about',
  '/apps',
  '/?app=chess',
  '/?app=sudoku',
  '/?app=youtube',
  // Additional resource-heavy apps
  '/apps/vscode',
  '/apps/spotify',
  '/apps/x',
  '/apps/firefox',
  '/?app=trash',
  '/?app=todoist',
];

for (const path of urls) {
  test(`accessibility audit for ${path}`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBe(true);
    const app = new URL(page.url()).searchParams.get('app');
    if (app) {
      const frame = page.locator(`[data-window-state][id="${app}"]`);
      await expect(frame.locator('.windowMainScreen > *').first()).toBeAttached();
      await expect(frame.getByText(/^Loading .+\.\.\.$/)).toHaveCount(0);
    } else if (path === '/') {
      await expect(page.locator('#desktop')).toBeVisible();
    } else if (path === '/apps') {
      await expect(page.locator('#app-grid a').first()).toBeVisible();
    } else {
      await expect(page.locator('#application-content > *').first()).toBeAttached();
      await expect(page.locator('#application-content')).not.toHaveText(/^Loading[. …]*$/i);
    }
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const counts = results.violations.reduce<Record<string, number>>(
      (acc, v) => {
        const impact = v.impact || 'minor';
        acc[impact] = (acc[impact] || 0) + 1;
        return acc;
      },
      {},
    );

    for (const [impact, max] of Object.entries(thresholds)) {
      const count = counts[impact] || 0;
      expect(
        count,
        `${path} has ${count} ${impact} violations (threshold ${max})`,
      ).toBeLessThanOrEqual(max);
    }
  });
}
