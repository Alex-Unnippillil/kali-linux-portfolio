import { chromium, expect } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch();
try {
  for (const serviceWorkers of ['allow', 'block']) {
    const page = await browser.newPage({ baseURL, serviceWorkers });
    const errors = [];
    // Chromium may send worker-initiated fetches even with the page offline.
    // Fail those requests as well so an uncached response cannot masquerade as a cache hit.
    let disconnected = false;
    let blockedFetches = 0;
    await page.context().route('**/*', async (route) => {
      if (disconnected && route.request().serviceWorker()) {
        blockedFetches++;
        await route.abort('internetdisconnected');
      } else await route.continue();
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
      window.workerCalls = 0;
      navigator.serviceWorker.register = (...args) => {
        window.workerCalls += 1;
        return register(...args);
      };
    });
    await page.goto('/apps');
    const links = page.locator('#app-grid [data-app-id]');
    await expect(links.first()).toBeVisible();
    const catalogSize = await links.count();
    await expect.poll(() => page.evaluate(() => window.workerCalls)).toBe(1);
    if (serviceWorkers === 'allow') {
      await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), {
        timeout: 30000,
      }).toBe(true);
      await expect.poll(() => page.evaluate(async () => Boolean(await caches.match('/apps', {
        ignoreSearch: true,
      })))).toBe(true);
      // Start with a cold catalog reload before a desktop page can populate
      // the runtime cache with shared chunks.
      disconnected = true;
      await page.context().setOffline(true);
      await page.reload();
      await expect(links).toHaveCount(catalogSize);
      await expect.poll(() => page.evaluate(() =>
        Array.from(document.querySelectorAll('#app-grid img')).filter((image) =>
          image.complete && !image.naturalWidth).length,
      )).toBe(0);
      const search = page.getByRole('searchbox');
      await search.fill('Sticky Notes');
      let reloads = 0;
      const navigated = (frame) => { if (frame === page.mainFrame()) reloads++; };
      page.on('framenavigated', navigated);
      disconnected = false;
      await page.context().setOffline(false);
      await page.waitForFunction(() => navigator.onLine);
      await page.waitForLoadState('networkidle');
      await expect(search).toHaveValue('Sticky Notes');
      page.off('framenavigated', navigated);
      expect(reloads).toBe(0);
      // A deep link must fetch its application online, even with the worker in control.
      await page.goto('/?app=calculator');
      const display = page.locator('#calculator').getByLabel('Calculator display');
      await expect(display).toBeVisible();
      await expect(page.locator('.calculator')).toHaveAttribute('data-ready', 'true');
      disconnected = true;
      await page.context().setOffline(true);
      await page.reload();
      await expect(page.locator('.calculator')).toHaveAttribute('data-ready', 'true');
      await display.fill('6*7');
      await display.press('Enter');
      await expect(display).toHaveValue('42');
      await page.goto('/apps');
      await expect(links).toHaveCount(catalogSize);
      await page.getByRole('searchbox').fill('Sticky Notes');
      await expect(links).toHaveCount(1);
      await expect(links).toHaveAttribute('data-app-id', 'sticky_notes');
      await page.goto('/apps/qr?unvisited=1');
      await expect(page.getByRole('heading', { name: 'Offline', exact: true })).toBeVisible();
      expect(blockedFetches).toBeGreaterThan(0);
      disconnected = false;
      await page.context().setOffline(false);
      await page.getByRole('button', { name: 'Retry' }).click();
      await expect(page.getByRole('heading', { name: 'Offline', exact: true })).toHaveCount(0);
      await expect(page.locator('#application-content')).toBeVisible();
    } else {
      await page.getByRole('searchbox').fill('Sticky Notes');
      await expect(links).toHaveCount(1);
      await expect(links).toHaveAttribute('data-app-id', 'sticky_notes');
      expect(await page.evaluate(() => typeof window.manualRefresh)).toBe('undefined');
    }
    expect(errors).toEqual([]);
    await page.close();
    console.log('Service worker policy ' + serviceWorkers + ' passed');
  }
} finally {
  await browser.close();
}
