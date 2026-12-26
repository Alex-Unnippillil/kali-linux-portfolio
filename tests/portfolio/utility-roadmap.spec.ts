import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return !/^https?:$/.test(url.protocol) || url.origin === new URL(baseURL!).origin
      ? route.continue() : route.abort();
  });
  await context.addInitScript(() => {
    let text = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (value: string) => { text = value; },
      readText: async () => text,
    } });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: async () => {
        document.documentElement.dataset.cameraRequested = 'yes';
        throw new Error('Unexpected camera request');
      },
    } });
  });
});

async function launch(page: Page, id: string) {
  await page.goto('/?app=' + id);
  const app = page.locator(`[id="${id}"][data-window-state] .windowMainScreen`);
  await expect(app).toBeVisible();
  return app;
}

test('clipboard history can be hidden, restored and cleared across windows', async ({ page }) => {
  const app = await launch(page, 'clipboard-manager');
  const press = (name: string) => app.getByRole('button', { name, exact: true }).click();
  const editor = app.getByLabel('Clipboard text');
  for (const text of ['sample one', 'sample two']) {
    await editor.fill(text);
    await press('Copy text');
  }
  await expect(app.getByRole('listitem')).toHaveCount(2);
  await press('Hide history');
  await expect(app.getByRole('listitem')).toHaveCount(0);
  await expect(app.getByRole('button', { name: /sample/ })).toHaveCount(0);
  await press('Show history');
  await expect(app.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(app.getByText('0 / 10')).toBeVisible();
  await expect(editor).toHaveValue('');
});

test('color picker measures foreground, background and reversed contrast', async ({ page }) => {
  const app = await launch(page, 'color-picker');
  const set = (name: string, value: string) => app.getByLabel(name, { exact: true }).evaluate((field, color) => {
    const input = field as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, color);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await set('Foreground', '#000000');
  await set('Background', '#ffffff');
  await expect(app.getByText('Contrast 21:1')).toBeVisible();
  await app.getByRole('button', { name: 'Swap colors' }).click();
  await expect(app.getByText('Contrast 21:1')).toBeVisible();
  await expect(app.getByLabel('Foreground')).toHaveValue('#ffffff');
  await set('Background', '#ffffff');
  await expect(app.getByText('Contrast 1:1')).toBeVisible();
});

test('password visibility does not change what Copy sends to a mock clipboard', async ({ page }) => {
  const app = await launch(page, 'password_generator');
  const press = (name: string) => app.getByRole('button', { name, exact: true }).click();
  await press('Generate');
  const field = app.getByLabel('Generated password');
  await press('Hide password');
  await expect(field).toHaveAttribute('type', 'password');
  await press('Copy');
  await press('Show password');
  await expect(field).toHaveAttribute('type', 'text');
  expect(await field.evaluate(async input => {
    const value = (input as HTMLInputElement).value;
    return value.length > 0 && value === await navigator.clipboard.readText();
  })).toBe(true);
});

test('lap CSV contains ordered hundredths and displayed split durations', async ({ page }) => {
  await page.clock.install();
  const app = await launch(page, 'timer_stopwatch');
  await app.getByRole('tab', { name: 'Stopwatch' }).click();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  const button = (name: string) => app.getByRole('button', { name, exact: true });
  await button('Start').click();
  for (const duration of [1110, 1220, 1330]) {
    await page.clock.fastForward(duration);
    await button('Lap').click();
  }
  await button('Stop').click();
  await page.clock.resume();
  const download = page.waitForEvent('download');
  await button('Export laps CSV').click();
  const rows = (await readFile(await (await download).path(), 'utf8')).trim().split(/\r?\n/);
  expect(rows).toEqual(['Lap,Cumulative,Split', '1,00:01.11,00:01.11', '2,00:02.33,00:01.22', '3,00:03.66,00:01.33']);
  for (const row of rows.slice(1)) {
    const [number, elapsed, split] = row.split(',');
    const lap = app.getByRole('listitem').filter({ hasText: 'Lap ' + number });
    await expect(lap).toContainText(elapsed);
    await expect(lap).toContainText('+' + split);
  }
});

test('QR generator passes its image through the real local decoder without a camera', async ({ page }) => {
  const app = await launch(page, 'qr');
  await app.getByRole('button', { name: /generate/i }).click();
  const message = 'Kali desktop · QR check 438';
  await app.getByLabel('QR content').fill(message);
  await app.getByRole('button', { name: 'Verify in scanner' }).click();
  await expect(app.getByRole('img', { name: 'Selected QR image' })).toBeVisible();
  await expect(app.getByText('QR code decoded')).toBeVisible();
  await expect(app.getByText(message, { exact: true })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-camera-requested', 'yes');
});

test('ASCII text dimensions match the exported characters and lines', async ({ page }) => {
  const app = await launch(page, 'ascii-art');
  // A bundled 48 × 48 icon produces a square grid at both cell sizes.
  await app.getByLabel('Choose an image').setInputFiles('public/themes/Yaru/system/folder.png');
  for (const size of [8, 12]) {
    await app.getByLabel('Cell size').fill(String(size));
    const width = 48 / size;
    await expect(app.getByLabel('ASCII dimensions')).toHaveText(`${width} characters wide · ${width} lines`);
    const imageExport = page.waitForEvent('download');
    await app.getByRole('button', { name: 'TXT', exact: true }).click();
    const text = await readFile(await (await imageExport).path(), 'utf8');
    const lines = text.replace(/\n$/, '').split('\n');
    expect(lines.map(line => Array.from(line).length)).toEqual(Array(width).fill(width));
  }
  await app.getByRole('button', { name: 'Typing Mode' }).click();
  const value = 'ABC\nXY\n🟢';
  await app.getByLabel('ASCII editor').fill(value);
  await expect(app.getByLabel('ASCII dimensions')).toHaveText('3 characters wide · 3 lines');
  const download = page.waitForEvent('download');
  await app.getByRole('button', { name: 'TXT', exact: true }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toBe(value);
});

test('FIGlet resets formatting without losing the selected font or message', async ({ page }) => {
  const app = await launch(page, 'figlet');
  const font = app.locator('button[aria-haspopup="listbox"]');
  await font.click();
  await app.getByRole('option').nth(1).click();
  const chosen = await font.innerText();
  await app.getByLabel('Text to convert').fill('Desk');
  await app.getByLabel('Layout', { exact: true }).selectOption('full');
  await app.getByLabel('Width', { exact: true }).fill('50');
  await app.getByLabel('Kerning').press('ArrowRight');
  await app.getByRole('button', { name: 'Reset formatting' }).click();
  await expect(app.getByLabel('Text to convert')).toHaveValue('Desk');
  await expect(font).toHaveText(chosen);
  await expect(app.getByLabel('Width', { exact: true })).toHaveValue('80');
  await expect(app.getByLabel('Layout', { exact: true })).toHaveValue('default');
  await expect(app.getByLabel('Kerning')).toHaveValue('0');
});

test('empty quote results clear all filters and preserve favorites', async ({ page }) => {
  const app = await launch(page, 'quote');
  await app.getByRole('button', { name: 'Favorite', exact: true }).click();
  const quote = await app.locator('.quote-card-content').innerText();
  const category = app.getByLabel('Filter by category');
  await category.selectOption('favorites');
  await app.getByLabel('Filter by author').fill('unknown author');
  await app.getByLabel('Search quotes').fill('unmatched text');
  await app.getByRole('button', { name: 'Clear search and filters' }).click();
  for (const label of ['Filter by category', 'Filter by author', 'Search quotes']) {
    await expect(app.getByLabel(label)).toHaveValue('');
  }
  await category.selectOption('favorites');
  await expect(app.locator('.quote-card-content')).toHaveText(quote);
});

test('project details copy a canonical page with the same title and source', async ({ page, context }) => {
  const app = await launch(page, 'project-gallery');
  await app.getByRole('searchbox').fill('crawler');
  await app.getByRole('button', { name: 'Web Crawler Studio' }).click();
  const source = await app.getByRole('link', { name: /repository documentation/i }).getAttribute('href');
  await app.getByRole('button', { name: 'Copy project link' }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(url).pathname).toBe('/projects/web-crawler');
  const fresh = await context.newPage();
  await fresh.goto(url);
  await expect(fresh.getByRole('heading', { name: 'Web Crawler Studio' })).toBeVisible();
  await expect(fresh.getByRole('link', { name: /repository documentation/i })).toHaveAttribute('href', source!);
});

test('local subnet summary matches the displayed values and is disabled on invalid input', async ({ page }) => {
  const app = await launch(page, 'subnet-calculator');
  const address = app.getByLabel('IPv4 address');
  await address.fill('192.0.2.141/27');
  const copy = app.getByRole('button', { name: 'Copy summary' });
  await copy.click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  for (const label of ['CIDR notation', 'Network address', 'Broadcast address', 'Usable host range']) {
    const field = app.locator('dt').filter({ hasText: label }).locator('..').locator('dd');
    expect(text).toContain(label + '  ' + (await field.innerText()));
  }
  await address.fill('invalid');
  await expect(copy).toBeDisabled();
});
