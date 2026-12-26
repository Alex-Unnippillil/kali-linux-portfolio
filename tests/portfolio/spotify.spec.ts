import { expect, test, type Page } from '@playwright/test';

// Keep the real app and window, but never contact Spotify from this suite.
test.use({ serviceWorkers: 'block' });

const playlist = 'https://open.spotify.com/embed/playlist/37i9dQZEVXcCKlDWFOXnz9';

async function mockSpotify(page: Page) {
  const requests: string[] = [];
  await page.route('https://open.spotify.com/**', async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ contentType: 'text/html', body: '<p>Simulated playlist player</p>' });
  });
  return requests;
}

test('clicking Spotify in the launcher opens the playlist without enabling optional requests', async ({ page }) => {
  const requests = await mockSpotify(page);
  await page.goto('/');
  await expect(page.locator('#desktop')).toBeVisible();
  await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
  const menu = page.getByTestId('whisker-menu-dropdown');
  await menu.getByRole('searchbox', { name: 'Search applications' }).fill('Spotify');
  const spotify = menu.getByTestId('whisker-menu-app-list').getByRole('button', { name: 'Spotify', exact: true });
  await expect(spotify).toBeVisible();
  expect(requests).toEqual([]);

  await spotify.click();
  const app = page.locator('#spotify');
  const player = app.getByTitle('Spotify playlist embed');
  await expect(player.contentFrame().getByText('Simulated playlist player')).toBeVisible();
  expect(requests).toEqual([playlist]);
  await expect(app.locator('.windowMainScreen').getByRole('checkbox')).toHaveCount(0);
  await expect(app.getByRole('button', { name: 'Load player' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('allow-network'))).toBe('false');
  await app.getByRole('button', { name: 'Window close', exact: true }).click();
  await expect(player).toHaveCount(0);
});

for (const [route, width] of [['/?app=spotify', 390], ['/apps/spotify', 1366]] as const) {
  test(`Spotify ignores old playlist choices and reconnects automatically on ${route}`, async ({ page }) => {
    const requests = await mockSpotify(page);
    await page.setViewportSize({ width, height: 768 });
    await page.addInitScript(() => {
      localStorage.setItem('spotify:playlist', 'sleep');
      localStorage.setItem('allow-network', 'false');
    });
    await page.goto(route);
    const player = page.getByTitle('Spotify playlist embed');
    const content = player.contentFrame().getByText('Simulated playlist player');
    await expect(content).toBeVisible();
    await expect(player).toHaveAttribute('sandbox', /allow-scripts/);
    expect(requests).toEqual([playlist]);
    await page.context().setOffline(true);
    await expect(player).toHaveCount(0);
    await expect(page.getByText('Offline. Reconnect to load Spotify.')).toBeVisible();
    await page.context().setOffline(false);
    await expect(content).toBeVisible();
    expect(requests).toEqual([playlist, playlist]);
    expect(await page.evaluate(() => localStorage.getItem('allow-network'))).toBe('false');
  });
}
