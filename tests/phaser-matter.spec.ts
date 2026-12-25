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
