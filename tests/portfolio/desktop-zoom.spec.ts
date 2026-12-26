import { expect, test, type Locator } from '@playwright/test';

// Chromium's default text is 16px and the widest launcher uses 14.67px
// labels. Raise the default to 150% and enforce a 22px minimum so fixed
// pixel text in the shell scales too, even at compact widths.
test.use({
  hasTouch: true,
  locale: 'en-US',
  timezoneId: 'UTC',
  launchOptions: { args: ['--blink-settings=defaultFontSize=24,minimumFontSize=22'] },
});

async function fitsHorizontally(locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 0.98 });
  const overflow = await locator.evaluate(el => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function checkWeekdays(grid: Locator) {
  const days = grid.getByRole('columnheader');
  await expect(days).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  // Table cells can fit while their actual text still overlaps.
  const gaps = await days.evaluateAll(headers => {
    const labels = headers.map(header => {
      const range = document.createRange();
      range.selectNodeContents(header);
      return range.getBoundingClientRect();
    });
    return labels.slice(1).map((label, index) => label.left - labels[index].right);
  });
  expect(Math.min(...gaps)).toBeGreaterThan(0);
}

for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`touch launcher, task preview and calendar with enlarged text at ${viewport.width}×${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.setFixedTime(new Date('2026-12-26T14:23:00Z'));
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#desktop')).toBeVisible();
    const bar = page.getByRole('navigation', { name: 'Desktop taskbar' });
    const clock = bar.getByRole('button', { name: /2:23 PM/i });
    await expect(clock).toBeVisible();
    await bar.getByRole('button', { name: 'Applications menu' }).tap();

    const launcher = page.getByTestId('whisker-menu-dropdown');
    const categories = launcher.getByRole('listbox', { name: 'Application categories' });
    const first = categories.getByRole('option', { name: 'Favorites', exact: true });
    const last = categories.getByRole('option', { name: '16 - Services and Other Tools', exact: true });
    await expect(launcher.getByRole('searchbox')).toBeFocused();
    await expect(last).toHaveCSS('font-size', '22px');
    await fitsHorizontally(launcher);
    await fitsHorizontally(categories);
    await page.keyboard.press('Tab');
    for (const [key, option] of [['End', last], ['Home', first], ['End', last]] as const) {
      await page.keyboard.press(key);
      await expect(option).toBeFocused();
      await expect(option).toHaveAttribute('aria-selected', 'true');
      await fitsHorizontally(option);
    }

    await page.keyboard.press('ArrowRight');
    const result = launcher.getByRole('button', { name: 'Availability Budget', exact: true });
    await expect(result).toBeFocused();
    await expect(result).toBeInViewport({ ratio: 0.98 });
    await page.keyboard.press('Enter');
    await expect(page.locator('#service-budget[data-window-state]')).toBeVisible();
    const task = bar.getByRole('button', { name: 'Availability Budget', exact: true });
    await expect(task).toHaveAttribute('aria-pressed', 'true');
    await expect(task).toHaveAccessibleDescription(/focused/i);
    await fitsHorizontally(bar);
    await task.press('ArrowDown');
    const preview = page.getByRole('dialog', { name: 'Availability Budget preview' });
    await fitsHorizontally(preview);
    await expect(preview.getByRole('button', { name: 'Switch to Availability Budget' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(task).toBeFocused();

    await clock.press('Enter');
    const calendar = page.getByRole('dialog', { name: 'Calendar', exact: true });
    const grid = calendar.getByRole('grid');
    const selected = grid.locator('[aria-selected="true"] button');
    await expect(selected).toHaveAccessibleName('Saturday, December 26, 2026');
    await expect(selected).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect(calendar.locator('[aria-live="polite"]')).toHaveText(['January 2027']);
    await expect(grid).toHaveAccessibleName('January 2027');
    await expect(selected).toHaveAccessibleName('Tuesday, January 26, 2027');
    await expect(selected).toBeFocused();
    await checkWeekdays(grid);
    await fitsHorizontally(calendar);
    await fitsHorizontally(grid);
    await page.keyboard.press('Escape');
    await expect(calendar).toHaveCount(0);
    await expect(clock).toBeFocused();
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  });
}
