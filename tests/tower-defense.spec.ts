import { expectGameReady } from './game-cue';
import { test, expect } from '@playwright/test';

test.use({ deviceScaleFactor: 2 });

test.beforeEach(async ({ page }) => {
  await page.goto('/apps/tower-defense');
  await expectGameReady(page);
});

test('a delayed display frame advances the wave without repainting each physics step', async ({ page }) => {
  const start = page.getByRole('button', { name: 'Start Waves' });
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page.getByTestId('tower-defense-wave')).toContainText('Next wave in');
  // Deliver 100 ms frames to the real game loop. Keep the browser clock and
  // each simulation step intact, counting only paints of the visible map.
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    const map = document.querySelector('canvas[aria-label="Tower defense map canvas"]')!;
    let time = performance.now();
    let current = -1;
    let repaints = 0;
    let frames = 0;
    window.requestAnimationFrame = (callback) => raf((now) => {
      if (current !== now) {
        current = now;
        time += 100;
        repaints = 0;
      }
      callback(time);
    });
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas === map) {
        repaints++;
        if (repaints === 1 && ++frames === 10) map.setAttribute('data-sampled-frames', '10');
        if (repaints > 1) map.setAttribute('data-repeated-paint', String(repaints));
      }
      return clear.apply(this, args);
    };
  });
  await expect(page.getByTestId('tower-defense-wave')).toContainText('enemies active');
  await expect(page.getByLabel('Tower defense map canvas')).toHaveAttribute('data-sampled-frames', '10');
  await expect(page.getByLabel('Tower defense map canvas')).not.toHaveAttribute('data-repeated-paint');
});

test('quick play start and pause freeze', async ({ page }) => {
  const waveStatus = page.getByTestId('tower-defense-wave');

  await page.getByRole('button', { name: 'Start Waves' }).click();
  await expect(waveStatus).toContainText('Next wave in', { timeout: 5000 });
  await expect(waveStatus).toContainText('enemies active', { timeout: 7000 });

  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();

  const frozenStatus = await waveStatus.textContent();
  await page.waitForTimeout(1000);
  await expect(waveStatus).toHaveText(frozenStatus ?? '', { timeout: 2000 });
});

test('wave drafts survive UI refresh and invalid enemy types cannot start', async ({ page }) => {
  const editor = page.getByLabel('Wave configuration JSON');
  const apply = page.getByRole('button', { name: 'Import Waves' });
  await editor.fill('[["broken"]]');
  await page.waitForTimeout(450);
  await expect(editor).toHaveValue('[["broken"]]');
  await apply.click();
  await expect(page.getByRole('status')).toContainText('fast or tank');
  await expect(page.getByTestId('tower-defense-wave')).toContainText('3 waves queued');
  await editor.fill('[["fast", "tank"]]');
  await apply.click();
  await expect(page.getByTestId('tower-defense-wave')).toContainText('1 wave queued');
});

test('high-DPI placement, upgrades, targeting and run budget', async ({ page }) => {
  const map = page.getByLabel('Tower defense map canvas');
  const rect = (await map.boundingBox())!;
  await map.click({ position: { x: rect.width * 0.85, y: rect.height * 0.45 } });
  await expect(page.getByRole('status')).toContainText('cannot be placed on the route');
  await map.click({ position: { x: rect.width * 0.85, y: rect.height * 0.55 } });
  await expect(page.getByText(/12 lives.*25 gold/)).toBeVisible();
  await map.press('t');
  await expect(page.getByRole('button', { name: 'Last', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Increase Damage/i }).click();
  await page.getByRole('button', { name: 'Start Waves' }).click();
  await expect(page.getByRole('button', { name: 'Undo Route' })).toBeDisabled();
  await expect(page.getByText(/12 lives.*15 gold/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset Run' }).click();
  await expect(page.getByText(/12 lives.*15 gold/)).toBeVisible();
});

test('fractional scaling reuses the map and the tower can be sold without a mouse button', async ({ page }) => {
  const map = page.getByLabel('Tower defense map canvas');
  await page.evaluate(() => {
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 4 / 3 });
  });
  await map.press('ArrowDown');
  await expect(map).toHaveJSProperty('width', Math.round(400 * 4 / 3));
  const changes = await map.evaluate((node) => {
    const observer = new MutationObserver(() => {});
    observer.observe(node, { attributes: true, attributeFilter: ['width', 'height'] });
    for (let i = 0; i < 4; i++) {
      node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    }
    const count = observer.takeRecords().length;
    observer.disconnect();
    return count;
  });
  expect(changes).toBe(0);
  await map.press('Enter');
  await page.getByRole('button', { name: 'Sell for 6g' }).click();
  await expect(page.getByText('12 lives · 31 gold')).toBeVisible();
  await page.getByRole('button', { name: 'Wave Designer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Back to map' })).toBeInViewport();
  await page.getByRole('button', { name: 'Back to map' }).click();
  await expect(map).toBeInViewport();
});
