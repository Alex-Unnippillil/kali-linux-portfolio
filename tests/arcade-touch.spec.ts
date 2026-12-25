import { expect, test } from '@playwright/test';

// The top bar, window chrome and dock leave only 218px for a game here.
test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

const withHelp = new Set(['asteroids', 'breakout', 'lane-runner', 'snake', 'space-invaders']);
const games = [
  ...withHelp, 'car-racer', 'pong', 'platformer', 'phaser_matter', 'pinball',
];

for (const id of games) {
  test(`${id} keeps its playfield and touch controls available in landscape`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/?app=' + id);
    const frame = page.locator(`#${id}[data-window-state] .windowMainScreen`);
    await expect(frame).toBeVisible();
    await expect(frame.locator(':scope > *').first()).toBeAttached();
    await expect(frame.getByText(/^Loading .+\.\.\.$/)).toHaveCount(0);
    const canvas = frame.locator('canvas').first();
    const button = (name: string) => frame.getByRole('button', { name, exact: true });
    const tap = async (name: string) => {
      // Check visibility before tap() can scroll a clipped control into view.
      await expect(button(name)).toBeInViewport({ ratio: 0.98 });
      await button(name).tap();
    };
    if (withHelp.has(id)) {
      await frame.getByRole('dialog', { name: /help/i })
        .getByRole('button', { name: 'Close', exact: true }).tap();
    }
    await expect(canvas).toBeInViewport({ ratio: 0.98 });
    switch (id) {
      case 'asteroids':
        await expect(button('Reset Progress')).toBeInViewport({ ratio: 0.98 });
        await tap('Novice');
        await tap('Fire');
        break;
      case 'breakout':
        await tap('Default layout');
        await canvas.tap();
        await expect(button('Levels')).toBeInViewport({ ratio: 0.98 });
        break;
      case 'lane-runner':
        await tap('Move left');
        await tap('Move right');
        break;
      case 'snake':
        await expect(frame.getByText('Tap or swipe to start')).toBeVisible();
        await tap('Move down');
        await expect(frame.getByText('Tap or swipe to start')).toHaveCount(0);
        break;
      case 'space-invaders':
        await tap('Start');
        await tap('Move right');
        await tap('Fire');
        await expect(button('Start')).toHaveCount(0);
        break;
      case 'car-racer':
        // A visible transferred canvas can still be blank while the worker loads.
        await expect.poll(() => canvas.evaluate(el => {
          const sample = document.createElement('canvas').getContext('2d')!;
          sample.drawImage(el as HTMLCanvasElement, 0, 0, 1, 1);
          return sample.getImageData(0, 0, 1, 1).data[3];
        })).toBe(255);
        await tap('Green');
        await expect(button('Green')).toHaveAttribute('aria-pressed', 'true');
        await tap('Start');
        await tap('Steer right');
        await tap('Boost');
        await expect(frame.getByText('Boost!', { exact: true })).toBeVisible();
        break;
      case 'pong':
        await tap('Practice');
        await expect(button('Practice')).toHaveAttribute('aria-pressed', 'true');
        await tap('Pause');
        await tap('Resume');
        break;
      case 'platformer':
      case 'phaser_matter':
        await tap('Move right');
        await tap('Jump');
        await tap('Pause');
        await tap('Resume');
        break;
      case 'pinball':
        await canvas.tap();
        await expect(frame.getByTestId('pinball-app')).toHaveAttribute('data-phase', 'playing');
        await tap('Left flipper');
        await tap('Right flipper');
        break;
    }
    await expect(canvas).toBeInViewport({ ratio: 0.98 });
    await expect.poll(() => canvas.evaluate(el => {
      const { left, top, width, height } = el.getBoundingClientRect();
      const front = document.elementFromPoint(left + width / 2, top + height / 2);
      return front?.closest('[data-window-state]')?.id;
    })).toBe(id);
    expect(errors).toEqual([]);
  });
}
