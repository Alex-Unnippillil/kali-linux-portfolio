import { expect, test } from '@playwright/test';
import { toolkit } from '../../data/toolkit';

test('each numbered category opens its own local tool and quick guide', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const menu = page.locator('#desktop-applications-menu');
  for (const { id, title, topic, tip } of toolkit) {
    await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
    await menu.locator('[data-category="topic-' + topic + '"]').click();
    const row = menu.locator('button[data-app-id="' + id + '"]');
    await expect(row).toHaveText(title);
    await row.press('Enter');
    const frame = page.locator('[data-window-state][id="' + id + '"]');
    const tool = frame.locator('[data-tool="' + id + '"]');
    await expect(tool.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const guide = frame.getByRole('button', { name: 'Quick guide for ' + title, exact: true });
    await guide.click();
    await expect(frame.getByRole('complementary')).toContainText(tip);
    await expect(frame.getByRole('button', { name: 'Close quick guide' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(guide).toBeFocused();
    await expect(tool).toBeVisible();
    await frame.getByRole('button', { name: 'Window close', exact: true }).click();
    await expect(frame).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('a phone keeps permission changes while the guide opens and supports reset', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=mode-inspector');
  const tool = page.locator('[data-tool="mode-inspector"]');
  await tool.getByLabel('Others read').check();
  await expect(tool.getByLabel('Octal mode')).toHaveValue('644');
  await page.getByRole('button', { name: 'Quick guide for File Permissions' }).click();
  await page.getByRole('button', { name: 'Close quick guide' }).click();
  await expect(tool.getByLabel('Octal mode')).toHaveValue('644');
  await tool.getByRole('button', { name: 'Reset' }).click();
  await expect(tool.getByLabel('Octal mode')).toHaveValue('640');
  expect(await tool.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('the browser can re-encode a local image and compare a reference checksum', async ({ page }) => {
  await page.goto('/?app=image-privacy');
  const image = page.getByRole('img', { name: 'Sample mountain landscape' });
  await expect(image).toBeVisible();
  const buffer = await image.screenshot();
  await page.getByLabel('Choose a local image').setInputFiles({ name: 'local.png', mimeType: 'image/png', buffer });
  await expect(page.getByRole('img', { name: 'Selected local image' })).toBeVisible();
  await expect(page.getByLabel('Choose a local image')).toHaveValue(/local\.png$/);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download clean PNG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('private-copy.png');
  expect(await file.failure()).toBeNull();
  await page.getByRole('button', { name: 'Use sample' }).click();
  await expect(page.getByLabel('Choose a local image')).toHaveValue('');
  await page.goto('/?app=file-integrity');
  const digest = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  await page.getByLabel('Local file', { exact: true }).setInputFiles({
    name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('abc'),
  });
  await page.getByRole('button', { name: 'Calculate SHA-256' }).click();
  await expect(page.getByText(digest, { exact: true })).toBeVisible();
  await page.getByLabel('Expected SHA-256 (optional)').fill(digest.toUpperCase());
  await expect(page.getByText('Digests match.')).toBeVisible();
});

test('a keyboard user can share a clean link even when clipboard access is denied', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('Denied')) },
    });
  });
  await page.goto('/?campaign=other#section');
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  const menu = page.locator('#desktop-applications-menu');
  await menu.getByRole('searchbox').fill('sha256sum');
  const row = menu.locator('[data-app-id="file-integrity"]');
  await row.press('Shift+F10');
  await menu.getByRole('button', { name: 'Copy app link' }).press('Enter');
  const field = menu.getByRole('textbox', { name: 'App link' });
  const url = new URL('/?app=file-integrity', page.url()).href;
  await expect(field).toHaveValue(url);
  await field.focus();
  await field.press('Escape');
  await expect(row).toBeFocused();
  await page.goto(url);
  await expect(page.locator('[data-tool="file-integrity"]')).toBeVisible();
});
