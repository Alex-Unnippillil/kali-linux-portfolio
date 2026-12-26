import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('reference desktop geometry, keyboard navigation and accessible launcher', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Applications menu' });
  await expect(page.locator('#desktop')).toBeVisible();
  await expect(page.locator('.main-window')).toHaveCount(0);
  await expect(page.locator('img[src="/wallpapers/kali-desktop.jpg"]:visible')).toBeVisible();
  const bar = page.getByRole('navigation', { name: 'Desktop taskbar' });
  expect(await bar.boundingBox()).toEqual({ x: 0, y: 0, width: 1920, height: 35 });
  await trigger.press('Enter');
  const launcher = page.getByTestId('whisker-menu-dropdown');
  const search = launcher.getByRole('searchbox');
  await expect(search).toBeFocused();
  expect(await launcher.boundingBox()).toEqual({ x: 0, y: 35, width: 570, height: 700 });
  expect(await search.locator('..').boundingBox()).toEqual({ x: 7, y: 42, width: 556, height: 32 });
  await page.keyboard.press('Tab');
  await expect(launcher.getByRole('option', { name: 'Favorites' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(launcher.getByRole('option', { name: 'Recently Used' })).toBeFocused();
  const audit = await new AxeBuilder({ page }).include('.main-navbar-vp')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('a single editor survives moving, switching, minimizing and reopening through search', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/?app=notepad');
  const editor = page.locator('#notepad');
  const content = editor.getByRole('textbox', { name: 'Note content' });
  const task = page.locator('button[data-context="taskbar"][data-app-id="notepad"]');
  await content.fill('workspace test');
  await task.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move to Workspace 2' }).click();
  await expect(editor).toBeHidden();
  await page.getByRole('button', { name: 'Workspace 2, 1 window', exact: true }).click();
  await expect(content).toHaveValue('workspace test');
  await editor.getByRole('button', { name: 'Window minimize' }).click();
  await page.getByRole('button', { name: 'Workspace 3', exact: true }).click();
  await page.getByRole('button', { name: 'Applications menu' }).click();
  const search = page.getByTestId('whisker-menu-dropdown').getByRole('searchbox');
  await search.fill('text editor');
  await search.press('Enter');
  await expect(page.getByRole('button', { name: 'Workspace 2, 1 window', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(editor).toHaveCount(1);
  await expect(content).toHaveValue('workspace test');
  await editor.getByRole('button', { name: 'Window maximize' }).click();
  await expect.poll(() => editor.boundingBox()).toEqual({ x: 0, y: 35, width: 1366, height: 733 });
  await editor.getByRole('button', { name: 'Restore window size' }).click();
  await expect(editor).toHaveAttribute('data-window-state', 'active');
});

test('the desktop receives context clicks immediately after resuming', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lock portfolio session' }).click();
  const resume = page.getByRole('button', { name: 'Resume portfolio' });
  await expect(resume).toBeFocused();
  await resume.press('Shift+F10');
  await resume.click();
  await page.mouse.click(360, 220, { button: 'right' });
  const context = page.getByRole('menu', { name: 'Desktop context menu' });
  await expect(context).toBeVisible();
  await context.getByRole('menuitem', { name: 'Desktop tips' }).click();
  await expect(context).toBeHidden();
  await expect(page.getByRole('complementary', { name: 'Using this desktop' })).toBeVisible();
});

test('custom panel ordering survives reload while stale pins are removed', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#desktop')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('pinnedApps', JSON.stringify(['terminal', 'retired', 'files', 'terminal'])));
  await page.reload();
  const pins = page.getByRole('list', { name: 'Pinned applications' }).getByRole('button');
  await expect(pins).toHaveCount(2);
  await expect(pins.first()).toHaveAccessibleName('Terminal');
  await expect(pins.last()).toHaveAccessibleName('Files');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pinnedApps'))).toBe('["terminal","files"]');
});

test('desktop tips open from the keyboard and return focus to the desktop', async ({ page }) => {
  await page.goto('/?app=about');
  const desktop = page.locator('#desktop');
  const tips = page.getByRole('complementary', { name: 'Using this desktop' });
  await expect(page.locator('#about')).toBeVisible();
  await expect(tips).toHaveCount(0);
  await desktop.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Desktop tips', exact: true }).click();
  await expect(tips).toBeVisible();
  await tips.getByRole('button', { name: 'Close desktop tips' }).press('Escape');
  await expect(tips).toHaveCount(0);
  await expect(desktop).toBeFocused();
  await expect(page.locator('#about')).toBeVisible();
});

test('launcher search opens Clipboard Manager and Color Picker in the desktop', async ({ page }) => {
  await page.goto('/');
  for (const [title, id] of [['Clipboard Manager', 'clipboard-manager'], ['Color Picker', 'color-picker']]) {
    await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
    const menu = page.getByTestId('whisker-menu-dropdown');
    await menu.getByRole('searchbox', { name: 'Search applications' }).fill(title);
    const result = menu.getByTestId('whisker-menu-app-list').getByRole('button', { name: title, exact: true });
    await expect(result).toHaveAttribute('data-app-id', id);
    await result.press('Enter');
    const frame = page.locator('[data-window-state][id="' + id + '"]');
    await expect(frame).toBeVisible();
    await frame.getByRole('button', { name: 'Window close', exact: true }).click();
    await expect(frame).toHaveCount(0);
  }
});
