import { expect, test } from '@playwright/test';

// This fixture owns every player response. It must never contact the provider.
test.use({ serviceWorkers: 'block' });

test('unreadable Spotify settings keep the playlist picker usable and media disconnected', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem'] as const) {
      const original = Storage.prototype[method];
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value(this: Storage, key: string, ...rest: string[]) {
          if (key === 'spotify:playlist') throw new DOMException('Blocked', 'SecurityError');
          return Reflect.apply(original, this, [key, ...rest]);
        },
      });
    }
  });
  await page.goto('/apps/spotify');
  const app = page.getByRole('region', { name: 'Spotify playlists' });
  await expect(app.getByRole('status')).toContainText('Saved playlist unavailable');
  await app.getByRole('button', { name: 'Chill', exact: true }).click();
  await expect(app.getByRole('status')).toContainText('until the window closes');
  await expect(app.getByRole('button', { name: 'Chill', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(app.locator('iframe')).toHaveCount(0);
});

for (const [route, width] of [['/?app=spotify', 390], ['/apps/spotify', 1366]] as const) {
  test(`Spotify respects network settings and keeps a local playlist on ${route}`, async ({ page }) => {
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 768 });
    await page.route('https://open.spotify.com/**', async (route) => {
      requests.push(route.request().url());
      await route.fulfill({ contentType: 'text/html', body: '<p>Simulated playlist player</p>' });
    });
    await page.goto(route);
    const app = page.getByRole('region', { name: 'Spotify playlists' });
    const consent = app.getByRole('checkbox', { name: 'Allow optional external requests' });
    const load = app.getByRole('button', { name: 'Load player' });
    const frame = app.locator('iframe');
    await expect(consent).not.toBeChecked();
    await expect(load).toBeDisabled();
    await expect(frame).toHaveCount(0);
    await app.getByRole('button', { name: 'Focus', exact: true }).click();
    const link = app.getByRole('link', { name: 'Open on Spotify' });
    await expect(link).toHaveAttribute('href', 'https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS');
    await page.reload();
    await expect(app.getByRole('button', { name: 'Focus', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await consent.check();
    await expect(load).toBeEnabled();
    expect(requests).toHaveLength(0);
    await load.click();
    await expect(frame.contentFrame().getByText('Simulated playlist player')).toBeVisible();
    expect(requests).toEqual(['https://open.spotify.com/embed/playlist/37i9dQZF1DX8Uebhn9wzrS']);
    await app.getByRole('button', { name: 'Mini player' }).click();
    await expect(frame).toHaveCSS('height', '152px');
    await app.getByRole('button', { name: 'Close player' }).click();
    await expect(frame).toHaveCount(0);
    await load.click();
    await expect(frame).toBeVisible();
    await page.context().setOffline(true);
    await expect(frame).toHaveCount(0);
    await expect(app.getByRole('status')).toContainText('Offline');
    await expect(load).toBeDisabled();
    await page.context().setOffline(false);
    await expect(load).toBeEnabled();
    await expect(frame).toHaveCount(0);
    await consent.uncheck();
    await expect(load).toBeDisabled();
    expect(errors).toEqual([]);
  });
}
