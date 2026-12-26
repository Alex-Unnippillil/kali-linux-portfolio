import { test, expect, type Page } from '@playwright/test';

async function openWindow(page: Page, id: string) {
  await page.goto('/?app=' + encodeURIComponent(id));
  const app = page.locator(`[id="${id}"][data-window-state] .windowMainScreen`);
  await expect(app).toBeVisible();
  return app;
}

for (const [id, title, open] of [
  ['beef', 'BeEF Workflow', 'Guide'],
  ['radare2', 'Radare2 Tutorial', 'Help'],
]) {
  test(id + ' has a scrollable keyboard lesson in a short window', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const app = await openWindow(page, id);
    const guide = app.getByRole('dialog', { name: title });
    await expect(guide).toBeVisible();
    await expect(guide).toBeFocused();
    const next = guide.getByRole('button', { name: 'Next', exact: true });
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(guide.getByRole('progressbar')).toHaveAttribute('value', '2');
    await page.keyboard.press('Escape');
    await expect(guide).toHaveCount(0);
    const reopen = app.getByRole('button', { name: open, exact: true });
    await reopen.click();
    const close = guide.getByRole('button', { name: 'Close' });
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await expect(close).toBeInViewport();
    await close.click();
    await expect(reopen).toBeFocused();
  });
}

test('a small Evidence Vault window handles cancellation, tags and named downloads', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const app = await openWindow(page, 'evidence-vault');
  const add = app.getByRole('button', { name: 'Add Note' });
  await add.click();
  await app.getByLabel('Note title').fill('Discard draft');
  await app.getByRole('button', { name: 'Cancel' }).click();
  await expect(add).toBeFocused();
  await expect(app.getByText('Discard draft')).toHaveCount(0);
  await app.getByLabel('Select file').setInputFiles({
    name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('Local sample'),
  });
  await app.getByLabel('Tags', { exact: true }).fill('Class/constructor');
  await app.getByRole('button', { name: 'Save file' }).click();
  await app.getByText('Class', { exact: true }).click();
  await app.getByRole('button', { name: 'constructor' }).click();
  const downloaded = page.waitForEvent('download');
  await app.getByRole('link', { name: 'Download' }).click();
  expect((await downloaded).suggestedFilename()).toBe('sample.txt');
  expect(await app.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
});

test('the offline lesson tracks progress and restarts at the first step', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await openWindow(page, 'reaver');
  const progress = app.getByRole('progressbar', { name: 'Lesson progress' });
  const total = Number(await progress.getAttribute('max'));
  expect(total).toBeGreaterThan(1);
  for (let i = 1; i < total; i++) {
    await app.getByRole('button', { name: 'Next' }).click();
    await expect(progress).toHaveAttribute('value', String(i + 1));
  }
  await app.getByRole('button', { name: 'Restart' }).click();
  await expect(progress).toHaveAttribute('value', '1');
  await expect(app.getByRole('button', { name: 'Previous' })).toBeDisabled();
});
