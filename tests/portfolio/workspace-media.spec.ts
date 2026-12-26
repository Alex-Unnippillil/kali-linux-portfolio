import { test, expect, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function open(page: Page, id: string) {
  await page.goto('/?app=' + id);
  return page.locator('[id="' + id + '"][data-window-state]');
}

test('Firefox navigates offline bookmarks without changing desktop history', async ({ page }) => {
  const app = await open(page, 'firefox');
  const url = page.url();
  await app.getByRole('button', { name: 'Kali NetHunter', exact: true }).click();
  await app.getByRole('button', { name: 'Go back' }).click();
  await expect(app.getByRole('heading', { name: 'Kali Linux Documentation' })).toBeVisible();
  await app.getByRole('button', { name: 'Go forward' }).click();
  await expect(app.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeVisible();
  expect(page.url()).toBe(url);
});

for (const path of ['/?app=spotify', '/apps/spotify']) {
  test('Spotify retries the mocked player in place on ' + path, async ({ page }) => {
    let requests = 0;
    await page.route('https://open.spotify.com/**', route =>
      route.fulfill({ contentType: 'text/html', body: '<p>Mock player ' + (++requests) + '</p>' }));
    await page.goto(path);
    const app = page.locator(path === '/apps/spotify' ? '#application-content' : '#spotify');
    const frame = app.getByTitle('Spotify playlist embed').contentFrame();
    await expect(frame.getByText('Mock player 1')).toBeVisible();
    const retry = app.getByRole('button', { name: 'Retry player' });
    const link = app.getByRole('link', { name: 'Open on Spotify' });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await expect(retry).toBeInViewport({ ratio: 0.99 });
      await expect(link).toBeInViewport({ ratio: 0.99 });
    }
    await retry.click();
    await expect(frame.getByText('Mock player 2')).toBeVisible();
    await expect(link).toHaveAttribute('href', /^https:\/\/open.spotify.com\/playlist\//);
    expect(requests).toBe(2);
  });
}

test('About navigation survives rejected writes and returns focus to the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('about-section', '__proto__');
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'about-section') throw new DOMException('Storage disabled');
      return original.call(this, key, value);
    };
  });
  const app = await open(page, 'about');
  const menu = app.getByRole('button', { name: 'About Alex sections' });
  await menu.click();
  await app.getByRole('button', { name: 'Education' }).click();
  await expect(app.getByText('Ontario Tech University', { exact: true }).first()).toBeVisible();
  await expect(menu).toBeFocused();
});

test('terminal has sequential sessions and working settings', async ({ page }) => {
  const app = await open(page, 'terminal');
  await app.getByRole('button', { name: 'New Tab' }).click();
  await expect(app.getByRole('tab', { name: 'Session 2' })).toBeVisible();
  await app.getByRole('button', { name: 'Terminal settings' }).click();
  await expect(app.getByLabel('Font size')).toBeVisible();
});

test('restore settings and file search focus after a miss', async ({ page }) => {
  const settings = await open(page, 'settings');
  const input = settings.getByLabel('Search settings');
  await input.fill('wallpaper');
  await settings.getByRole('button', { name: 'Clear settings search' }).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();

  const editor = await open(page, 'vscode');
  await editor.getByRole('button', { name: 'Search repository files', exact: true }).click();
  const files = editor.getByLabel('Search repository files by name');
  await files.fill('qqq-no-such-file');
  await editor.getByRole('button', { name: 'Clear file search' }).click();
  await expect(files).toBeFocused();
  await expect(files).toHaveValue('');
});

for (const [appId, label] of [['x', 'Search loaded posts'], ['youtube', 'Search playlists or loaded videos']]) {
  test(appId + ' clears only the local search with Escape', async ({ page }) => {
    const app = await open(page, appId);
    const query = app.getByLabel(label);
    await query.fill('unmatched-video');
    await query.press('Escape');
    await expect(query).toHaveValue('');
    await expect(query).toBeFocused();
  });
}

test('Firefox keeps the article and its links reachable in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const app = await open(page, 'firefox');
  const link = app.getByRole('link', { name: /Open kali.org\/docs/i });
  await link.scrollIntoViewIfNeeded();
  await expect(link).toBeInViewport({ ratio: 0.99 });
  const last = app.locator('section a').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 0.99 });
  await app.getByRole('button', { name: 'Kali NetHunter', exact: true }).click();
  await expect(app.getByRole('heading', { name: 'Kali NetHunter & Downloads' })).toBeInViewport();
});

for (const [id, label] of [['contact', 'Attach files'], ['settings', 'App volume'], ['quote', 'Search quotes']]) {
  test(id + ' confines labels to the scrolling form in landscape', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const app = await open(page, id);
    const field = app.getByLabel(label, { exact: true }).first();
    await expect(field).toBeVisible();
    await field.scrollIntoViewIfNeeded();
    await expect(field).toBeInViewport();
    expect(await app.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
  });
}
