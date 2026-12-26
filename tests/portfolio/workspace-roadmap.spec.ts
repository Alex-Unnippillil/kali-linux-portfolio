import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 940 } });
test.beforeEach(async ({ context, baseURL }) => {
  const local = new URL(baseURL!).origin;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'open.spotify.com')
      return route.fulfill({ contentType: 'text/html', body: '<p>Local player fixture</p>' });
    if (url.origin !== local || /^\/api\/(youtube|x)\//.test(url.pathname)) return route.abort();
    return route.continue();
  });
});

const open = async (page: Page, id: string) => {
  await page.goto('/?app=' + id);
  const app = page.locator('[id="' + id + '"][data-window-state]');
  await expect(app).toBeVisible({ timeout: 20000 });
  return app;
};

test('Notepad compares two concurrent drafts and keeps both after a reload', async ({ page, context }) => {
  const original = await open(page, 'notepad');
  await expect(original.getByLabel('Note content')).toBeVisible();
  const other = await context.newPage();
  const copy = await open(other, 'notepad');
  await expect(copy.getByLabel('Note content')).toBeVisible();
  await original.getByLabel('Note content').fill('Notebook A');
  await copy.getByLabel('Note content').fill('Notebook B');
  const comparison = copy.getByRole('region', { name: 'Compare note versions' });
  await expect(comparison).toContainText('Notebook A');
  await expect(comparison).toContainText('Notebook B');
  await copy.getByRole('button', { name: 'Keep both' }).click();
  await expect(comparison).toHaveCount(0);
  await other.reload();
  await expect(copy.getByLabel('Note content')).toHaveValue('Notebook B');
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem('kali-notepad-notes') || '[]')
    .map((note: { content: string }) => note.content))).toEqual(['Notebook A', 'Notebook B']);
});

test('Firefox rewinds a blocked preview without duplicating article history', async ({ page }) => {
  const app = await open(page, 'firefox');
  const url = page.url();
  await app.getByRole('button', { name: 'Kali NetHunter', exact: true }).click();
  const address = app.getByLabel('Address bar');
  await address.fill('https://example.invalid/blocked');
  await address.press('Enter');
  const back = app.getByRole('button', { name: 'Go back' });
  const forward = app.getByRole('button', { name: 'Go forward' });
  await app.getByRole('button', { name: 'Return to last local article' }).click();
  await expect(app.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeVisible();
  await back.click();
  await expect(app.getByRole('heading', { name: 'Kali Linux Documentation' })).toBeVisible();
  await forward.click();
  await expect(app.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeVisible();
  await forward.click();
  await expect(address).toHaveValue('https://example.invalid/blocked');
  await expect(forward).toBeDisabled();
  expect(page.url()).toBe(url);
});

test('Calculator memory round-trips a 64-bit hexadecimal value through decimal', async ({ page }) => {
  const app = await open(page, 'calculator');
  await app.getByRole('button', { name: 'toggle programmer mode' }).click();
  const base = app.getByLabel('Number base');
  await base.selectOption('16');
  const display = app.getByLabel('Calculator display');
  await display.fill('FEDCBA9876543210');
  await app.getByRole('button', { name: 'add to memory', exact: true }).click();
  await app.getByRole('button', { name: 'clear', exact: true }).click();
  await base.selectOption('10');
  await app.getByRole('button', { name: 'recall memory' }).click();
  await expect(display).toHaveValue('18364758544493064720');
  await base.selectOption('16');
  await expect(display).toHaveValue('FEDCBA9876543210');
});

test('Terminal recall and reload follow each numbered tab’s own history setting', async ({ page }) => {
  const app = await open(page, 'terminal');
  const input = app.locator('.xterm-helper-textarea:visible');
  const ready = () => expect(app.locator('.xterm-rows:visible')).toContainText('kali');
  const history = (suffix = '') => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'),
    'kali-terminal-history' + suffix);
  const command = async (text: string) => {
    await ready();
    await input.focus();
    await page.keyboard.type(text);
    await input.press('Enter');
  };
  const recall = async () => {
    await ready();
    await input.press('ArrowUp');
    await input.press('Enter');
  };
  await command('echo first');
  await expect.poll(() => history()).toEqual(['echo first']);
  await app.getByRole('button', { name: 'New Tab' }).click();
  await command('echo second');
  await expect.poll(() => history('-2')).toEqual(['echo second']);
  await app.getByRole('tab', { name: 'Session 1' }).click();
  await recall();
  await expect.poll(() => history()).toEqual(['echo first', 'echo first']);
  await app.getByRole('tab', { name: 'Session 2' }).click();
  await recall();
  await expect.poll(() => history('-2')).toEqual(['echo second', 'echo second']);
  await app.getByRole('button', { name: 'Terminal settings' }).click();
  await app.getByRole('button', { name: 'Save this session' }).click();
  await expect(app.getByText(/Reload starts with empty history/)).toBeVisible();
  await page.reload();
  await recall();
  await expect.poll(() => history()).toEqual(['echo first', 'echo first', 'echo first']);
  await app.getByRole('button', { name: 'New Tab' }).click();
  await ready();
  await input.press('ArrowUp');
  await expect(app.locator('.xterm-rows:visible')).not.toContainText('second');
  await app.getByRole('button', { name: 'Terminal settings' }).click();
  await expect(app.getByRole('button', { name: 'Save this session' })).toHaveAttribute('aria-pressed', 'false');
  await app.getByRole('button', { name: 'Save this session' }).click();
  await expect.poll(() => history('-2')).toEqual([]);
  await expect.poll(() => history()).toEqual(['echo first', 'echo first', 'echo first']);
});

test('Repository Editor restores one compared file while preserving other undo stacks', async ({ page }) => {
  const app = await open(page, 'vscode');
  const lines = app.locator('.view-lines');
  await expect(lines).toContainText('Kali', { timeout: 20000 });
  const input = app.locator('.monaco-editor textarea.inputarea');
  const insert = async (text: string) => {
    await input.focus();
    await input.press('Control+Home');
    await page.keyboard.insertText(text);
    await expect(lines).toContainText(text);
  };
  await insert('firstDraft');
  await app.getByRole('button', { name: 'Quick Open files' }).click();
  const picker = app.getByRole('combobox', { name: 'Quick Open file name' });
  await picker.fill('package.json');
  await picker.press('Enter');
  await expect(lines).toContainText('unnippillil');
  await insert('secondDraft');
  await app.getByRole('button', { name: 'Local changes, 2 files' }).click();
  await app.getByRole('button', { name: 'Compare README.md' }).click();
  const changes = app.getByRole('region', { name: 'Changes in README.md' });
  await expect(changes.locator('pre').first()).not.toContainText('firstDraft');
  await expect(changes.locator('pre').last()).toContainText('firstDraft');
  await changes.getByRole('button', { name: 'Restore bundled README.md' }).click();
  await expect(app.getByRole('button', { name: 'Local changes, 1 files' })).toBeVisible();
  await expect(lines).toContainText('secondDraft');
  await input.press(await page.evaluate(() => navigator.userAgent.includes('Macintosh')) ? 'Meta+z' : 'Control+z');
  await expect(app.getByRole('button', { name: 'Local changes, 0 files' })).toBeVisible();
});

test('X exposes the exact selected post URL when the clipboard rejects a copy', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: () => Promise.reject(new Error('Denied')) },
  }));
  const app = await open(page, 'x');
  const article = app.getByRole('article').first();
  const link = await article.getByRole('link', { name: 'Open post' }).getAttribute('href');
  expect(link).toBeTruthy();
  const copy = article.getByRole('button', { name: 'Copy post link' });
  await copy.focus();
  await copy.press('Enter');
  const field = app.getByLabel('Post URL');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(link!);
  expect(await field.evaluate((input: HTMLInputElement) =>
    input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0))).toBe(link);
  await field.press('Escape');
  await expect(copy).toBeFocused();
  await expect(article).toBeVisible();
});

test('Spotify keeps a copyable URL while offline and reconnects one player', async ({ page, context }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async (url: string) => { sessionStorage.setItem('copied', url); } },
  }));
  const app = await open(page, 'spotify');
  const player = app.getByTitle('Spotify playlist embed');
  const fixture = player.contentFrame().getByText('Local player fixture');
  await expect(fixture).toBeVisible();
  const url = (await player.getAttribute('src'))!.replace('/embed/', '/');
  await context.setOffline(true);
  try {
    await expect(player).toHaveCount(0);
    await expect(app.getByRole('heading', { name: /Spotify playlist/ })).toBeVisible();
    await expect(app.getByLabel('Playlist URL')).toHaveValue(url);
    await app.getByRole('button', { name: 'Copy playlist link' }).click();
    expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(url);
  } finally {
    await context.setOffline(false);
  }
  await expect(fixture).toBeVisible();
  await expect(player).toHaveCount(1);
});

test('YouTube restores an offline Watch later removal to its original position', async ({ page, context }) => {
  const ids = ['example0001', 'example0002', 'example0003'];
  await page.addInitScript(items => {
    if (localStorage.getItem('youtube:watch-later') === null) localStorage.setItem('youtube:watch-later',
      JSON.stringify(items.map((id, index) => ({
        id, title: 'Local example ' + index, thumbnail: '', channelName: 'Local', channelId: 'UCxPIJ3hw6AOwomUWh5B7SfQ',
      }))));
  }, ids);
  const app = await open(page, 'youtube');
  const order = () => page.evaluate(() => JSON.parse(localStorage.getItem('youtube:watch-later') || '[]')
    .map((item: { id: string }) => item.id));
  await app.getByRole('button', { name: /^Watch later/ }).click();
  await context.setOffline(true);
  try {
    await app.getByRole('button', { name: 'Remove Local example 1 from Watch later' }).click();
    await expect.poll(order).toEqual([ids[0], ids[2]]);
    await app.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect.poll(order).toEqual(ids);
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await app.getByRole('button', { name: /^Watch later/ }).click();
  await expect(app.getByRole('button', { name: /Watch Local example/ })).toHaveCount(3);
  expect(await order()).toEqual(ids);
});

test('About skills remain searchable without external badges or graph requests', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (/img\.shields\.io|ghchart\.rshah\.org/.test(request.url())) requests.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('allow-network', 'false');
    localStorage.setItem('about-section', 'skills');
  });
  const app = await open(page, 'about');
  await app.getByLabel('Filter skills').first().fill('AWS');
  await app.getByRole('button', { name: 'AWS', exact: true }).click();
  await expect(app.getByText('Amazon Web Services', { exact: true })).toBeVisible();
  await page.reload();
  await expect(app.getByRole('button', { name: 'AWS', exact: true })).toBeVisible();
  expect(requests).toEqual([]);
});

test('Settings blocks stale imports and resets after a wallpaper edit in another tab', async ({ context, page }) => {
  const settings = async (tab: Page, section: 'appearance' | 'profiles') => {
    await tab.goto('/apps/settings');
    const app = tab.getByTestId('settings-center');
    await expect(app.getByRole('slider', { name: 'App volume' })).toBeEnabled();
    const category = app.getByRole('combobox', { name: 'Settings category' });
    if (await category.isVisible()) await category.selectOption(section);
    else await app.getByRole('navigation', { name: 'Settings categories' }).getByRole('button',
      { name: section === 'appearance' ? 'Personalization' : 'Profiles & backup', exact: true }).click();
    return app;
  };
  const app = await settings(page, 'appearance');
  const stale = await context.newPage();
  const backup = await settings(stale, 'profiles');
  const forest = app.getByRole('button', { name: 'Forest light', exact: true });
  await forest.click();
  await expect(forest).toHaveAttribute('aria-pressed', 'true');
  await backup.getByLabel('Import settings file').setInputFiles({
    name: 'earlier.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ kind: 'kali-desktop-settings', version: 1,
      settings: { wallpaper: 'wall-2', useKaliWallpaper: true, volume: 51 } })),
  });
  const dialog = backup.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText('Preferences changed in another tab');
  await expect(dialog.getByRole('button', { name: 'Apply changes' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await backup.getByRole('button', { name: 'Reset preferences…' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Preferences changed in another tab');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await settings(page, 'appearance');
  await expect(forest).toHaveAttribute('aria-pressed', 'true');
});
