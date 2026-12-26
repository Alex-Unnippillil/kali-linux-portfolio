import { expect, test } from '@playwright/test';
import { text } from 'node:stream/consumers';

test('inspect a header and switch to a related utility without carrying the file over', async ({ page }) => {
  await page.goto('/?app=file-signature');
  const win = page.locator('[data-tool="file-signature"]');
  await win.getByLabel('Choose a file').setInputFiles({
    name: 'review.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(win.getByText('PDF', { exact: true })).toBeVisible();
  await expect(win.getByText(/Unusual extension/)).toBeVisible();
  await page.getByRole('button', { name: 'Quick guide for File Signature' }).click();
  const guide = page.getByRole('complementary');
  await guide.getByRole('button', { name: 'Add to Favorites' }).click();
  await expect(guide.getByText('Added to Favorites.')).toBeVisible();
  await guide.getByRole('button', { name: /File Integrity/ }).click();
  const input = page.locator('[data-tool="file-integrity"]').getByLabel('Local file', { exact: true });
  await expect(input).toHaveValue('');
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  await page.locator('[data-category="favorites"]').click();
  await expect(page.locator('#desktop-applications-menu button[data-app-id="file-signature"]')).toBeVisible();
});

test('manifest verification reports matched, changed and missing files', async ({ page }) => {
  await page.goto('/?app=checksum-manifest');
  const tool = page.locator('[data-tool="checksum-manifest"]');
  await tool.getByRole('button', { name: 'Clear all' }).click();
  const hash = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const names = ['one', 'two', 'three'];
  await tool.getByLabel('Manifest text').fill(names.map((name) => hash + '  ' + name).join('\n'));
  await tool
    .getByLabel('Files to verify')
    .setInputFiles(
      names
        .slice(0, 2)
        .map((name, i) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(i ? 'xyz' : 'abc') })),
    );
  await tool.getByRole('button', { name: 'Verify files' }).click();
  await expect(tool.getByText('1 matched · 2 issues')).toBeVisible();
  await expect(tool.getByText('Mismatch', { exact: true })).toBeVisible();
  await expect(tool.getByText('Missing file', { exact: true })).toBeVisible();
});

test('a phone can filter local log evidence and download the normalized event', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=log-timeline');
  const tool = page.locator('[data-tool="log-timeline"]');
  await tool
    .getByLabel('Log text')
    .fill('2026-01-01T01:02:03+01:00 WARN Check disk\n2026-01-01T01:00:00Z INFO Completed');
  await tool.getByLabel('Search events').fill('disk');
  const started = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Export filtered' }).click();
  const result = await text(await (await started).createReadStream());
  expect(result).toContain('2026-01-01T00:02:03.000Z');
  expect(result).toContain('Check disk');
  expect(result).not.toContain('Completed');
});

test('case notes round-trip through a local file with no sample entries', async ({ page }) => {
  await page.goto('/?app=case-notes');
  const tool = page.locator('[data-tool="case-notes"]');
  await tool.getByText('New case', { exact: true }).click();
  await tool.getByLabel('Case title').fill('Local review');
  await tool.getByLabel('Entry', { exact: true }).fill('Check clock settings');
  await tool.getByRole('button', { name: 'Add entry' }).click();
  const started = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Save JSON' }).click();
  const data = await text(await (await started).createReadStream());
  expect(JSON.parse(data).notes).toHaveLength(1);
  await page.reload();
  await tool
    .getByLabel('Open case')
    .setInputFiles({ name: 'case.json', mimeType: 'application/json', buffer: Buffer.from(data) });
  await expect(tool.getByText('Check clock settings')).toBeVisible();
  await expect(tool.getByLabel('Case title')).toHaveValue('Local review');
});

test('format conversion keeps a Unicode round-trip local and handles malformed input', async ({ page }) => {
  await page.goto('/?app=text-formats');
  const tool = page.locator('[data-tool="text-formats"]');
  await tool.getByRole('textbox', { name: 'Input', exact: true }).fill('Note ✓');
  await tool.getByRole('button', { name: /Swap formats/ }).click();
  await expect(tool.getByRole('textbox', { name: 'Result', exact: true })).toHaveValue('Note ✓');
  await tool.getByRole('textbox', { name: 'Input', exact: true }).fill('!');
  await expect(tool.getByRole('alert')).toContainText('Base64');
  await expect(tool.getByRole('button', { name: 'Copy result' })).toBeDisabled();
});

test('narrow converter tabs keep their labels and respond to Home and End', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/?app=converter');
  const tabs = page.getByRole('tablist', { name: 'Converter tools' }).getByRole('tab');
  await expect(tabs).toHaveCount(4);
  for (const width of [320, 390, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    await expect
      .poll(() =>
        tabs.evaluateAll((items) => items.every((item) => item.scrollWidth <= item.clientWidth + 1)),
      )
      .toBe(true);
  }
  await tabs.first().press('End');
  await expect(tabs.last()).toBeFocused();
  await tabs.last().press('Home');
  await expect(tabs.first()).toBeFocused();
});

test('the mobile board options keep both targeting labels inside the controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=battleship');
  const options = page.getByRole('button', { name: /Targeting Heatmap/i });
  await options.scrollIntoViewIfNeeded();
  for (const width of [390, 320, 480, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const control of [options, page.getByRole('button', { name: 'Reset Grid', exact: true })]) {
      await expect.poll(() => control.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
  }
});
