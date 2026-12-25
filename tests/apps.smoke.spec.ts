import { test, expect } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from '../data/desktopFolders';

// registryCoverage.test.tsx checks this projection against the real registry.
// Exercise the same href and window chrome as a visitor, including IDs such as
// "2048" and "mimikatz/offline" which cannot be used as plain CSS IDs.
const ids = DEFAULT_DESKTOP_FOLDERS.flatMap(({ id, items }) => [id, ...items]);

test('catalog matches all registered desktop targets and recovers from empty search', async ({ page }) => {
  await page.goto('/apps');
  const links = page.locator('#app-grid a[data-app-id]');
  await expect(links).toHaveCount(ids.length);
  const found = await links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-app-id')));
  expect(found.sort()).toEqual([...ids].sort());
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.getByRole('searchbox').fill('no such application 123456789');
  await expect(links).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(links).toHaveCount(ids.length);
  await links.first().focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
});

for (const id of ids) {
  test(`launches, maximizes, minimizes, restores and reopens ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/apps');
    const link = page.locator(`#app-grid a[data-app-id="${id}"]`);
    await expect(link).toHaveAttribute('href', '/?app=' + encodeURIComponent(id));
    const title = await link.getAttribute('aria-label');
    expect(title).toBeTruthy();
    await link.click();
    await expect(page.locator('main')).toBeVisible();
    const frame = page.locator(`[data-window-state][id="${id}"]`);
    const ready = async () => {
      await expect(frame).toBeVisible();
      await expect(frame).toHaveAttribute('aria-hidden', 'false');
      if (id !== 'settings') {
        await expect(frame.locator('.windowMainScreen > *').first()).toBeAttached();
        await expect(frame.getByText(/^Loading .+\.\.\.$/)).toHaveCount(0);
      }
      await expect(frame.getByText(/Something went wrong\.|^Unable to load /)).toHaveCount(0);
    };
    await ready();
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('main#desktop')).toBeVisible();
    // This tutorial is intentionally modal on first visit.
    if (id === 'radare2') {
      const dismiss = frame.getByRole('button', { name: 'Close', exact: true });
      if (await dismiss.isVisible()) await dismiss.click();
    }
    const maximize = frame.getByRole('button', { name: 'Window maximize', exact: true });
    if (await maximize.isVisible() && await maximize.isEnabled()) {
      await maximize.click();
      await expect(frame).toHaveAttribute('data-window-state', 'maximized');
      await frame.getByRole('button', { name: 'Restore window size', exact: true }).click();
      await expect(frame).not.toHaveAttribute('data-window-state', 'maximized');
    }
    const launch = async () => {
      await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
      const menu = page.getByTestId('whisker-menu-dropdown');
      await menu.getByRole('searchbox').fill(title!);
      await menu.getByTestId('whisker-menu-app-list').getByRole('button', { name: title!, exact: true }).click();
      await ready();
    };
    await frame.getByRole('button', { name: 'Window minimize', exact: true }).click();
    await expect(frame).toHaveAttribute('aria-hidden', 'true');
    await launch();
    await frame.getByRole('button', { name: 'Window close', exact: true }).click();
    await expect(frame).toHaveCount(0);
    await launch();
    expect(errors).toEqual([]);
  });
}
