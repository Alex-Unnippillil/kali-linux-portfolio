import { expect, test, type Locator, type Page } from '@playwright/test';
import { text } from 'node:stream/consumers';

async function open(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const tool = page.locator('[data-tool="' + id + '"]');
  await expect(tool).toBeVisible({ timeout: 20000 });
  return tool;
}

async function saved(page: Page, action: Locator) {
  const event = page.waitForEvent('download');
  await action.click();
  return text(await (await event).createReadStream());
}

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') return;
  await page.setViewportSize({ width: 320, height: 740 });
  const tool = page.locator('[data-tool]').first();
  await expect.poll(() => tool.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('Image Privacy applies a JPEG rotation once and omits the original EXIF block', async ({ page }) => {
  const tool = await open(page, 'image-privacy');
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 16;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'red'; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = 'blue'; ctx.fillRect(16, 0, 16, 16);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const photo = Buffer.from(encoded, 'base64');
  // TIFF orientation 6 and a GPS directory with a synthetic latitude reference.
  const exif = Buffer.from('45786966000049492a00080000000200120103000100000006000000' +
    '25880400010000002600000000000000010001000200020000004e00000000000000', 'hex');
  const buffer = Buffer.concat([photo.subarray(0, 2), Buffer.from([255, 225, 0, exif.length + 2]), exif, photo.subarray(2)]);
  await tool.getByLabel('Choose a local image').setInputFiles({ name: 'rotated.jpg', mimeType: 'image/jpeg', buffer });
  await expect(tool.getByText('32 × 16 px', { exact: true })).toBeVisible();
  await expect(tool.getByText('16 × 32 px · Rotated')).toBeVisible();
  const preview = tool.getByAltText('Selected local image');
  const upright = await preview.evaluate(async (node: HTMLImageElement) => {
    await node.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(node, 0, 0);
    return ctx.getImageData(8, 5, 1, 1).data[0] > 200 && ctx.getImageData(8, 25, 1, 1).data[2] > 200;
  });
  expect(upright).toBe(true);
  const ready = page.waitForEvent('download');
  await tool.getByRole('link', { name: 'Download clean PNG' }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await ready).createReadStream()) chunks.push(chunk);
  const png = Buffer.concat(chunks);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([16, 32]);
  expect(png.includes('eXIf') || png.includes('Exif')).toBe(false);
});

test('Component Ledger exports the filtered license changes separately from versions', async ({ page }) => {
  const tool = await open(page, 'component-ledger');
  await tool.getByRole('button', { name: 'Compare releases' }).click();
  await tool.getByLabel('Change type').selectOption('Version');
  await expect(tool.getByRole('cell', { name: 'Version' })).toHaveCount(2);
  await tool.getByLabel('Change type').selectOption('License');
  await tool.getByLabel('Find components').fill('folio');
  const csv = await saved(page, tool.getByRole('link', { name: 'Export CSV' }));
  expect(csv.split('\r\n')).toEqual(['Package,Change,Previous,Current', 'folio-index,License,MIT,Apache-2.0']);
});

test('Mail Authentication updates both alignment and the policy result on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const tool = await open(page, 'mail-auth');
  await expect(tool.getByText('DKIM · studio.example')).toBeVisible();
  await tool.getByLabel('DKIM result').selectOption('unaligned');
  await expect(tool.getByText('DKIM · dispatch.example')).toBeVisible();
  await expect(tool.getByRole('heading', { name: 'DMARC fail' })).toBeVisible();
  await tool.getByLabel('SPF result').selectOption('aligned');
  await expect(tool.getByText('SPF · studio.example')).toBeVisible();
  await expect(tool.getByRole('heading', { name: 'DMARC pass' })).toBeVisible();
});

test('Job Journal shows a recovered job once and retains both attempts', async ({ page }) => {
  const tool = await open(page, 'job-journal');
  await tool.getByRole('button', { name: 'Group retries' }).click();
  await tool.getByLabel('Outcome').selectOption('recovered');
  await expect(tool.getByText('1 job · 1 recovered', { exact: false })).toBeVisible();
  const row = tool.getByRole('row', { name: /report-rollup/ });
  await expect(row.getByRole('cell', { name: '2', exact: true })).toBeVisible();
  await expect(row).toContainText('11:40 · Time limit');
  await expect(row).toContainText('12:40 · Published');
});

test('Schedule Viewer crosses the spring clock change and rejects a missing wall time', async ({ page }) => {
  const tool = await open(page, 'schedule-viewer');
  await tool.getByLabel('Schedule time zone').selectOption('America/New_York');
  await tool.getByLabel('Last run in local time').fill('2026-03-08T00:30');
  await tool.getByRole('button', { name: 'Hourly' }).click();
  await expect(tool.getByText(/Daylight saving change/)).toBeVisible();
  await expect(tool.locator('time').nth(0)).toContainText('01:30 UTC-05:00');
  await expect(tool.locator('time').nth(1)).toContainText('03:30 UTC-04:00');
  await tool.getByLabel('Last run in local time').fill('2026-03-08T02:30');
  await expect(tool.getByText(/local time was skipped/)).toBeVisible();
  await expect(tool.locator('time')).toHaveCount(0);
});

test('File Permissions changes only one bit between 640 and 644', async ({ page }) => {
  const tool = await open(page, 'mode-inspector');
  await tool.getByRole('button', { name: 'Compare from 640' }).click();
  await tool.getByRole('button', { name: '644' }).click();
  await expect(tool.getByText('Others can now read contents')).toBeVisible();
  await tool.getByRole('button', { name: 'Directory', exact: true }).click();
  await expect(tool.getByText('Others can now list names')).toBeVisible();
  await expect(tool.locator('[data-changed=true]')).toHaveCount(1);
  await expect(tool.locator('[data-changed=true]').getByLabel('Others read')).toBeChecked();
});

test('Event Gap Finder includes the first and last expected event', async ({ page }) => {
  const tool = await open(page, 'event-gaps');
  await tool.getByLabel('Event IDs').fill('2 3 4');
  await tool.getByLabel('Expected first ID').fill('1');
  await tool.getByLabel('Expected last ID').fill('5');
  await expect(tool.getByText('1, 5', { exact: true })).toBeVisible();
  await expect(tool.getByText('3 entries · 3 unique · 2 missing')).toBeVisible();
});

test('Sign-in Policy identifies the only failing requirement', async ({ page }) => {
  const tool = await open(page, 'access-policy');
  const table = tool.getByRole('table', { name: 'Sign-in decision by requirement' });
  await expect(table.getByRole('cell', { name: 'Fail' })).toHaveCount(1);
  await expect(table.getByRole('row', { name: /Device/ })).toContainText('Fail');
  await tool.getByLabel('Device managed').check();
  await expect(table.getByRole('cell', { name: 'Pass' })).toHaveCount(3);
});

test('Storage Map compares capacity on one scale with both free space and relative use', async ({ page }) => {
  const tool = await open(page, 'storage-map');
  await tool.getByLabel('Compare volume').selectOption('2');
  await expect(tool.getByText(/Shared scale 0–256 GiB/)).toBeVisible();
  await expect(tool.getByText(/32 GiB free · 75.0% used/)).toBeVisible();
  await expect(tool.getByText(/31 GiB free · 87.9% used/)).toBeVisible();
});

test('Session Review separates touching sessions from a one-minute overlap by keyboard', async ({ page }) => {
  const tool = await open(page, 'session-review');
  await tool.getByLabel('Sample account').selectOption({ label: 'Lina' });
  await tool.getByRole('button', { name: /^Travel laptop/ }).press('Enter');
  await expect(tool.getByText(/121 min active · 1 min shared/)).toBeVisible();
  await tool.getByRole('button', { name: /^Library desktop/ }).press('Enter');
  await expect(tool.getByText(/80 min active · 0 min shared/)).toBeVisible();
});

test('Capture Statistics reconciles the two sample totals with per-protocol deltas', async ({ page }) => {
  const tool = await open(page, 'capture-stats');
  await tool.getByLabel('Named capture').selectOption('archive');
  await tool.getByRole('button', { name: 'Compare captures' }).click();
  const table = tool.getByRole('table', { name: 'Protocol byte changes' });
  const changes = await table.locator('tbody td:last-child').allTextContents();
  const [from, to, total] = (await table.locator('tfoot td').allTextContents()).map(Number);
  expect(changes.length).toBeGreaterThan(2);
  expect(total).toBe(to - from);
  expect(total).toBe(changes.reduce((sum, value) => sum + Number(value), 0));
});

test('DNS Health shows zero measurements separately from a total outage', async ({ page }) => {
  const tool = await open(page, 'dns-health');
  await tool.getByLabel('Sample resolver').selectOption({ label: 'Local cache' });
  await tool.getByRole('button', { name: /^08:00/ }).click();
  await expect(tool.getByText('0 ms mean response time')).toBeVisible();
  await tool.getByRole('button', { name: /^12:00/ }).click();
  await expect(tool.getByText('Latency unavailable')).toBeVisible();
  await expect(tool.getByText('5 of 5 requests failed')).toBeVisible();
});

test('Redaction Desk updates final review after undo and copies just the displayed preview', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => { document.body.dataset.copied = text; } },
  }));
  const tool = await open(page, 'redaction-desk');
  const source = tool.getByLabel('Original text');
  await source.fill('Mira and Ravi');
  for (const start of [0, 9]) {
    await source.evaluate((el: HTMLTextAreaElement, pos) => { el.focus(); el.setSelectionRange(pos, pos + 4); }, start);
    await tool.getByRole('button', { name: 'Mask selection' }).click();
  }
  await expect(tool.getByText('2 masked regions · 0 awaiting review')).toBeVisible();
  await tool.getByRole('button', { name: 'Undo mask' }).click();
  await expect(tool.getByText('1 masked region · 1 awaiting review')).toBeVisible();
  await tool.getByRole('button', { name: 'Copy preview' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-copied', '[redacted] and Ravi');
  await tool.getByRole('button', { name: 'Restore mask' }).click();
  await expect(tool.getByLabel('Masked preview')).toHaveValue('[redacted] and [redacted]');
});

test('Backup Calendar keeps the date and event count in a different local zone', async ({ page }) => {
  const tool = await open(page, 'backup-calendar');
  await tool.getByLabel('Keep through').fill('2024-02-29');
  await tool.getByLabel('Daily', { exact: true }).fill('1');
  await tool.getByLabel('Weekly', { exact: true }).fill('0');
  await tool.getByLabel('Monthly', { exact: true }).fill('1');
  await tool.getByLabel('Restore time zone').selectOption('America/Los_Angeles');
  await expect(tool.getByText(/Next restore.*29 Feb 2024.*UTC-08:00/)).toBeVisible();
  await expect(tool.getByText('1 unique date')).toBeVisible();
  const calendar = await saved(page, tool.getByRole('button', { name: 'Download ICS' }));
  expect(calendar.match(/DTSTART;VALUE=DATE:\d+/g)).toEqual(['DTSTART;VALUE=DATE:20240229']);
  expect(calendar).toContain('Restore point - Daily / Monthly');
});

test('File Integrity compares different names and clears a stale result after any change', async ({ page }) => {
  const tool = await open(page, 'file-integrity');
  await tool.getByRole('button', { name: 'Compare two files' }).click();
  const sample = (name: string, content: string) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
  await tool.getByLabel('First file', { exact: true }).setInputFiles(sample('first.txt', 'abc'));
  await tool.getByLabel('Second file', { exact: true }).setInputFiles(sample('other.txt', 'abc'));
  const check = tool.getByRole('button', { name: 'Compare files' });
  await check.click();
  await expect(tool.getByText('File contents match.')).toBeVisible();
  await tool.getByLabel('Second file', { exact: true }).setInputFiles(sample('other.txt', 'abd'));
  await expect(tool.getByText('File contents match.')).toHaveCount(0);
  await check.click();
  await expect(tool.getByText('File contents differ.')).toBeVisible();
  await tool.getByRole('button', { name: 'Clear first file' }).click();
  await expect(tool.getByText('File contents differ.')).toHaveCount(0);
  await expect(check).toBeDisabled();
});

test('Timestamp Converter preserves invalid and duplicate timestamp positions when exporting', async ({ page }) => {
  const tool = await open(page, 'time-converter');
  await tool.getByRole('button', { name: 'Batch', exact: true }).click();
  await tool.getByLabel('Batch timestamps').fill('60\nbad input\n60');
  const report = await saved(page, tool.getByRole('button', { name: 'Export batch' }));
  expect(report.trim().split('\r\n')).toEqual([
    'Line\tStatus\tResult', '1\tConverted\t1970-01-01T00:01:00.000Z',
    '2\tInvalid\tInvalid Unix seconds input', '3\tConverted\t1970-01-01T00:01:00.000Z',
  ]);
});

test('Log Timeline includes both boundaries of an incident spanning midnight in the report', async ({ page }) => {
  const tool = await open(page, 'log-timeline');
  await tool.getByLabel('Log text').fill([
    '2026-05-14T23:58:00Z INFO Earlier', '2026-05-14T23:59:00Z INFO Start',
    '2026-05-15T00:01:00Z INFO End', '2026-05-15T00:02:00Z INFO Later',
  ].join('\n'));
  await tool.getByLabel('Incident window').check();
  await tool.getByLabel('From UTC').fill('2026-05-14T23:59');
  await tool.getByLabel('Through UTC').fill('2026-05-15T00:01');
  await expect(tool.getByText('1 before · 2 inside · 1 after')).toBeVisible();
  await expect(tool.getByRole('listitem')).toHaveCount(2);
  const report = await saved(page, tool.getByRole('button', { name: 'Export filtered' }));
  expect(report.trim().split('\n')).toEqual(['2026-05-14T23:59:00.000Z INFO Start', '2026-05-15T00:01:00.000Z INFO End']);
});

test('Checksum Manifest downloads outcomes without paths, file data or digests', async ({ page }) => {
  const tool = await open(page, 'checksum-manifest');
  await tool.getByLabel('Files to verify').setInputFiles({
    name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Changed sample text'),
  });
  await tool.getByRole('button', { name: 'Verify files' }).click();
  const report = await saved(page, tool.getByRole('button', { name: 'Save verification report' }));
  expect(JSON.parse(report)).toEqual({
    algorithm: 'SHA-256', matched: 0, issues: 2,
    files: [{ name: 'notes.txt', state: 'Mismatch' }, { name: 'empty.bin', state: 'Missing file' }],
  });
});

test('File Signature explains the PNG marker and labels a truncated prefix as uncertain', async ({ page }) => {
  const tool = await open(page, 'file-signature');
  await expect(tool.getByText(/The marker 89 is followed/)).toBeVisible();
  await tool.getByLabel('Choose a file').setInputFiles({
    name: 'partial.png', mimeType: 'application/octet-stream', buffer: Buffer.from([137, 80, 78]),
  });
  await expect(tool.getByText('Uncertain · Incomplete prefix')).toBeVisible();
  await expect(tool.getByText(/More bytes are needed/)).toBeVisible();
});

test('Case Notes guards close, cancels, saves a pending draft and opens entries in UTC order', async ({ page }) => {
  const tool = await open(page, 'case-notes');
  await tool.getByRole('button', { name: 'New case' }).click();
  await tool.getByLabel('Case title').fill('Two observations');
  const entry = tool.getByLabel('Entry', { exact: true });
  await entry.fill('Second note');
  await tool.getByLabel('Time in UTC').fill('2026-05-01T12:00');
  await tool.getByRole('button', { name: 'Add entry' }).click();
  await entry.fill('Earlier note');
  await tool.getByLabel('Time in UTC').fill('2026-05-01T11:00');
  const close = page.getByRole('button', { name: 'Window close', exact: true });
  await close.click();
  const guard = page.getByRole('dialog', { name: 'Save changes before closing?' });
  await guard.getByRole('button', { name: 'Cancel' }).click();
  await expect(entry).toHaveValue('Earlier note');
  await close.click();
  const json = await saved(page, guard.getByRole('button', { name: 'Save and close' }));
  await expect(tool).toHaveCount(0);
  expect(JSON.parse(json).notes.map((note: { time: string }) => note.time)).toEqual(['2026-05-01T11:00', '2026-05-01T12:00']);
  const restored = await open(page, 'case-notes');
  await restored.getByLabel('Open case').setInputFiles({ name: 'roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect(restored.getByRole('listitem').first()).toContainText('Earlier note');
  await expect(restored.getByRole('listitem').last()).toContainText('Second note');
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('Earlier note');
});

test('Text Formats verifies multilingual byte lengths and clears a malformed result', async ({ page }) => {
  const tool = await open(page, 'text-formats');
  await tool.getByLabel('Input', { exact: true }).fill('東京 ✓');
  await tool.getByRole('combobox', { name: 'To', exact: true }).selectOption({ label: 'Hex bytes' });
  await expect(tool.getByText('10 input bytes · 29 output bytes')).toBeVisible();
  await expect(tool.getByText('Round trip verified · 10 original bytes match')).toBeVisible();
  await tool.getByRole('button', { name: /Swap formats/ }).click();
  await expect(tool.getByLabel('Result', { exact: true })).toHaveValue('東京 ✓');
  await tool.getByLabel('Input', { exact: true }).fill('0X');
  await expect(tool.getByLabel('Result', { exact: true })).toHaveValue('');
  await expect(tool.getByText(/Round trip verified/)).toHaveCount(0);
});
