import { expect, test } from '@playwright/test';

test('desktop shelves leave the southeast handle and active app usable', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/?app=firefox');
  const browser = page.locator('#firefox[data-window-state]');
  const list = page.getByRole('complementary', { name: 'Application List panel' });
  const toggle = list.getByRole('button', { name: /^Application List/ });
  await expect(toggle).toBeVisible();
  await expect(list.locator('li')).toHaveCount(0);

  const handle = browser.locator('[data-resize-direction="se"]');
  const corner = await handle.boundingBox();
  const before = await browser.boundingBox();
  if (!corner || !before) throw new Error('Expected a resizable browser');
  const x = corner.x + corner.width / 2;
  const y = corner.y + corner.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 80, y - 60, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await browser.boundingBox())?.width).toBeLessThan(before.width - 70);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(list.getByRole('button', { name: /Notepad Reopen window/i })).toBeVisible();
  await toggle.click();
  await expect(list.locator('li')).toHaveCount(0);

  await browser.getByRole('button', { name: 'Window minimize' }).click();
  for (const width of [1366, 844, 640]) {
    await page.setViewportSize({ width, height: 768 });
    const boxes = await page.locator('.desktop-window-shelf, [data-guide-compact]').evaluateAll(elements =>
      elements.map(el => el.getBoundingClientRect().toJSON()).sort((left, right) => left.left - right.left),
    );
    expect(boxes).toHaveLength(3);
    for (const box of boxes) expect(box.top).toBeGreaterThanOrEqual(768 - 58);
    expect(boxes[0].right).toBeLessThan(boxes[1].left);
    expect(boxes[1].right).toBeLessThan(boxes[2].left);
  }
});
