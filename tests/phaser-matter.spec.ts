import { expect, test } from '@playwright/test';

test('Phaser starts, restores a keyboard binding and collects a coin without freezing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/apps/phaser_matter');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'ArrowRight' }).click();
  await page.keyboard.press('d');
  await expect(page.getByRole('button', { name: 'KeyD' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'KeyD' })).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.keyboard.down('d');
  await expect(page.getByText(/Collect both coins.*1\/2/)).toBeVisible({ timeout: 10000 });
  await page.keyboard.up('d');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(page.getByText(/Collect both coins.*0\/2/)).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the playfield follows the parent through landscape and portrait resizing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?app=phaser_matter');
  const field = page.getByRole('group', { name: 'Physics Lab playfield' });
  const canvas = field.locator('canvas');
  for (const [width, height] of [[844, 390], [390, 844], [890, 410], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await expect(canvas).toBeVisible();
    await expect.poll(() => canvas.evaluate(node => {
      const b = node.getBoundingClientRect();
      const p = node.parentElement!.getBoundingClientRect();
      return b.height > 100 && Math.abs(b.width - b.height * 4 / 3) < 2
        && b.left >= p.left - 1 && b.top >= p.top - 1
        && b.right <= p.right + 1 && b.bottom <= p.bottom + 1;
    })).toBe(true);
  }
});
