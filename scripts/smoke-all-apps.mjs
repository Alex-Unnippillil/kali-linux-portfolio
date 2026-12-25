import { chromium, firefox, webkit, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSmokePage } from './smoke-page.mjs';

const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const directory = fileURLToPath(new URL('../pages/apps/', import.meta.url));
const routes = fs.readdirSync(directory, { recursive: true })
  .filter((file) => /\.[jt]sx?$/.test(file))
  .map((file) => '/apps/' + file.split(path.sep).join('/').replace(/\.[jt]sx?$/, ''))
  .map((route) => route.replace(/\/index$/, ''))
  .sort();
const results = [];

// browser.newPage owns an isolated context. A shared context can serve a
// previous app's cached navigation (Firefox 304) or restore another window's
// data. Keep the cold-start HTTP assertion and close the context with the page.
async function check(engine, browser, route, run) {
  let page;
  const errors = new Set();
  try {
    page = await openSmokePage(engine, { baseURL, viewport: { width: 1366, height: 768 } });
    page.setDefaultTimeout(15000);
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const source = msg.location().url?.split(/[?#]/)[0];
      errors.add(source ? `${msg.text()} (${source})` : msg.text());
    });
    page.on('pageerror', (err) => errors.add(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) errors.add(`HTTP ${res.status()} ${res.url().split(/[?#]/)[0]}`);
    });
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    if (!response?.ok()) throw new Error(`HTTP ${response?.status() ?? 'no response'}`);
    await run(page);
    await expect(page.getByText(/Something went wrong\.|^Unable to load /)).toHaveCount(0);
    await page.waitForFunction(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  } catch (error) {
    errors.add(error.message);
  } finally {
    const error = [...errors].join('\n');
    results.push({ browser, route, error });
    console[error ? 'error' : 'log'](`[${browser}] ${route} ${error || 'OK'}`);
    await page?.close();
  }
}

for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await type.launch();
  try {
    let registry = [];
    await check(browser, name, '/apps', async (page) => {
      const grid = page.locator('#app-grid');
      await expect(grid).toHaveAttribute('data-registry-count', /^[1-9]\d*$/, { timeout: 15000 });
      const count = Number(await grid.getAttribute('data-registry-count'));
      const links = grid.locator('a[data-app-id]');
      await expect(links).toHaveCount(count);
      registry = await links.evaluateAll((nodes) => nodes.map((node) => ({
        id: node.dataset.appId, href: node.getAttribute('href'),
      })));
      expect(new Set(registry.map(({ id }) => id)).size).toBe(count);
      for (const { id, href } of registry) expect(new URL(href, baseURL).searchParams.get('app')).toBe(id);
    });
    const cases = [
      ...routes.filter((route) => route !== '/apps').map((route) => ({ route })),
      ...registry.map(({ id, href }) => ({ route: href, id })),
    ];
    const worker = async () => {
      while (cases.length) {
        const { route, id } = cases.shift();
        await check(browser, name, route, async (page) => {
          if (!id) {
            await expect(page.locator('#application-content > *').first()).toBeAttached({ timeout: 15000 });
            await expect(page.locator('#application-content')).not.toHaveText(/^Loading[. …]*$/i);
            return;
          }
          const frame = page.locator(`[data-window-state][id="${id}"]`);
          await expect(frame).toBeVisible({ timeout: 15000 });
          await expect(frame).toHaveAttribute('aria-hidden', 'false');
          if (id !== 'settings') {
            await expect(frame.locator('.windowMainScreen > *').first()).toBeAttached({ timeout: 15000 });
            await expect(frame.getByText(/^Loading .+\.\.\.$/)).toHaveCount(0, { timeout: 15000 });
          }
          await expect(frame.getByRole('button', { name: 'Window close', exact: true })).toBeVisible();
        });
      }
    };
    await Promise.all(Array.from({ length: 3 }, worker));
  } finally {
    await browser.close();
  }
}
if (process.env.SMOKE_LOG) fs.writeFileSync(process.env.SMOKE_LOG, JSON.stringify(results, null, 2));
const failures = results.filter(({ error }) => error);
console.log(`${results.length - failures.length}/${results.length} browser checks passed.`);
if (failures.length) process.exitCode = 1;
