import { expect, test } from '@playwright/test';

test('the wallpaper animates only when all windows are out of view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?app=calculator');
  const app = page.locator('#calculator[data-window-state]');
  const activeLayers = page.locator('[style*="ambient"]');
  await expect(app).toBeVisible();
  await expect(page.getByTestId('wallpaper-dimming')).toBeAttached();
  await expect(activeLayers).toHaveCount(0);
  await expect(page.locator('[class*="spin_2"]')).toHaveCount(0);
  await app.getByRole('button', { name: 'Window minimize', exact: true }).click();
  await expect(app).toHaveAttribute('aria-hidden', 'true');
  // The portfolio window underneath still needs the rendering budget.
  const about = page.locator('#about[data-window-state]');
  await expect(about).toHaveAttribute('aria-hidden', 'false');
  await expect(activeLayers).toHaveCount(0);
  await about.getByRole('button', { name: 'Window close', exact: true }).click();
  await expect(activeLayers).toHaveCount(3);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(activeLayers).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(activeLayers).toHaveCount(3);
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  const menu = page.getByTestId('whisker-menu-dropdown');
  await menu.getByRole('searchbox').fill('Calculator');
  await menu.getByTestId('whisker-menu-app-list').getByRole('button', { name: 'Calculator', exact: true }).click();
  await expect(app).toHaveAttribute('aria-hidden', 'false');
  await expect(activeLayers).toHaveCount(0);
});
