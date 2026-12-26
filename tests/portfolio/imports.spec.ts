import { expect, test, type Page } from '@playwright/test';
import { text } from 'node:stream/consumers';

async function openTool(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const tool = page.locator('[data-tool="' + id + '"]');
  await expect(tool).toBeVisible({ timeout: 20000 });
  return tool;
}

test('Component Ledger imports nested packages and exports only matching rows as safe CSV', async ({ page }) => {
  const tool = await openTool(page, 'component-ledger');
  await tool.getByRole('button', { name: 'Import CycloneDX' }).click();
  const bom = {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    components: [{
      name: 'Sample editor', type: 'application', version: '1.0.0',
      licenses: [{ license: { id: 'MIT' } }],
      components: [{
        name: '@sample/layout', type: 'library', version: '2.0.0',
        licenses: [{ license: { id: 'Apache-2.0' } }],
      }],
    }],
  };
  await tool.getByLabel('CycloneDX file').setInputFiles({
    name: 'components.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bom)),
  });
  await expect(tool.getByText('2 of 2 packages · 2 licenses')).toBeVisible();
  await tool.getByLabel('License', { exact: true }).selectOption('Apache-2.0');
  await expect(tool.getByRole('cell', { name: '@sample/layout' })).toBeVisible();
  const started = page.waitForEvent('download');
  await tool.getByRole('link', { name: 'Export CSV' }).click();
  const file = await started;
  expect(file.suggestedFilename()).toBe('components.csv');
  expect(await text(await file.createReadStream())).toBe("Package,Version,License,Type\r\n'@sample/layout,2.0.0,Apache-2.0,library");
});

test('Job Journal groups events privately and keeps the last summary after a malformed line', async ({ page }) => {
  const tool = await openTool(page, 'job-journal');
  const open = tool.getByRole('button', { name: 'Import journal' });
  await open.click();
  const input = tool.getByLabel('Journal JSON lines');
  const summarize = tool.getByRole('button', { name: 'Summarize events' });
  await input.fill([
    { _SYSTEMD_UNIT: 'gallery.service', PRIORITY: '3', MESSAGE: 'Demo garden' },
    { _SYSTEMD_UNIT: 'gallery.service', PRIORITY: '4' },
    { UNIT: 'clock.timer', PRIORITY: '6' },
  ].map(item => JSON.stringify(item)).join('\n'));
  await summarize.click();
  await expect(tool.getByText('3 events · 1 error · 1 warning')).toBeVisible();
  await expect(tool).not.toContainText(/gallery\.service|Demo garden|clock\.timer/);
  await expect(tool.getByText('Unit 02')).toBeVisible();
  await tool.getByLabel('Units with errors').check();
  await expect(tool.getByText('Unit 02')).toHaveCount(0);
  await open.click();
  await input.fill('{"UNIT":"sample"}\n{');
  await summarize.click();
  await expect(tool.getByRole('alert')).toContainText('Line 2');
  await expect(input).toHaveValue('');
  await expect(tool.getByText('Unit 01')).toBeVisible();
});

test('File Permissions keeps the same bits when switching interpretation on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tool = await openTool(page, 'mode-inspector');
  const directory = tool.getByRole('button', { name: 'Directory', exact: true });
  await directory.click();
  await expect.poll(() => directory.evaluate(el => {
    const label = document.createRange();
    label.selectNodeContents(el);
    return label.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth + 1;
  })).toBe(true);
  await expect(tool.getByText('List names · Write needs traversal')).toBeVisible();
  await tool.getByLabel('Owner traverse').check();
  await expect(tool.getByLabel('Octal mode')).toHaveValue('740');
  await expect(tool.getByText('List names · Traverse · Change entries')).toBeVisible();
  await tool.getByRole('button', { name: 'File', exact: true }).press('Enter');
  await expect(tool.getByLabel('Owner execute')).toBeChecked();
  await expect(tool.getByLabel('Symbolic mode')).toHaveValue('rwxr-----');
  expect(await tool.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('Redaction Desk masks an exact selection and restores it on undo', async ({ page }) => {
  const tool = await openTool(page, 'redaction-desk');
  const source = tool.getByLabel('Original text');
  const preview = tool.getByLabel('Masked preview');
  await source.fill('Aster workshop');
  await source.press('Home');
  for (let i = 0; i < 5; i++) await source.press('Shift+ArrowRight');
  await tool.getByRole('button', { name: 'Mask selection' }).click();
  await expect(preview).toHaveValue('[redacted] workshop');
  await expect(source).not.toBeEditable();
  await tool.getByRole('button', { name: 'Undo mask' }).click();
  await expect(source).toBeEditable();
  await expect(preview).toHaveValue('Aster workshop');
});

test('Timestamp Converter preserves valid row order and highlights the invalid batch line', async ({ page }) => {
  const tool = await openTool(page, 'time-converter');
  await tool.getByRole('button', { name: 'Batch', exact: true }).click();
  const input = tool.getByLabel('Batch timestamps');
  await input.fill('0\ninvalid\n60.25');
  await expect(tool.getByLabel('Batch results')).toHaveValue('1970-01-01T00:00:00.000Z\n1970-01-01T00:01:00.250Z');
  await expect(tool.getByText('2 converted · 1 invalid')).toBeVisible();
  await tool.getByRole('button', { name: /^Line 2/ }).click();
  await expect(input).toBeFocused();
  await page.keyboard.type('30');
  await expect(tool.getByText('3 converted · 0 invalid')).toBeVisible();
  await expect(tool.getByLabel('Batch results')).toHaveValue(/00:00:30\.000Z/);
});

test('Backup Calendar merges overlapping retention rules into one all-day ICS event', async ({ page }) => {
  const tool = await openTool(page, 'backup-calendar');
  await tool.getByLabel('Keep through').fill('2026-05-31');
  for (const name of ['Daily', 'Weekly', 'Monthly']) await tool.getByLabel(name, { exact: true }).fill('1');
  await expect(tool.getByText('1 unique date')).toBeVisible();
  const started = page.waitForEvent('download');
  await tool.getByRole('button', { name: 'Download ICS' }).click();
  const file = await started;
  expect(file.suggestedFilename()).toBe('backup-2026-05-31.ics');
  const calendar = await text(await file.createReadStream());
  expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  expect(calendar).toContain('DTSTART;VALUE=DATE:20260531\r\nDURATION:P1D');
  expect(calendar).toContain('SUMMARY:Restore point - Daily / Weekly / Monthly');
  expect(calendar).toMatch(/END:VCALENDAR\r\n$/);
});

test('Capture Statistics aggregates quoted Wireshark CSV fields and ranks by bytes or packets', async ({ page }) => {
  const tool = await openTool(page, 'capture-stats');
  const csv = '"Protocol","Length","Info"\r\n"TCP","60","Demo, start"\r\n"TCP","80","Sample"\r\n"UDP","160","Other"';
  await tool.getByLabel('Wireshark CSV').setInputFiles({
    name: 'summary.csv', mimeType: 'text/csv', buffer: Buffer.from(csv),
  });
  await expect(tool.getByText('Import total · 3 packets · 300 bytes')).toBeVisible();
  await expect(tool.getByRole('heading', { name: 'UDP summary' })).toBeVisible();
  await tool.getByLabel('Rank by').selectOption('packets');
  await expect(tool.getByRole('heading', { name: 'TCP summary' })).toBeVisible();
  await expect(tool.getByText('140 bytes', { exact: true })).toBeVisible();
  await expect(tool.getByText('2 packets · 70.0 bytes on average')).toBeVisible();
});
