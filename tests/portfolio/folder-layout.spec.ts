import { expect, test } from '@playwright/test';
import { DEFAULT_DESKTOP_FOLDERS } from '../../data/desktopFolders';

const sizes = [
  [1366, 768], [390, 844], [844, 390], [768, 1024],
  [1920, 1080], [2560, 1440], [3840, 2160],
];

for (const folder of DEFAULT_DESKTOP_FOLDERS) {
  test(`${folder.title} shortcuts stay reachable through viewport changes`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/?app=' + folder.id);
    const frame = page.locator(`[data-window-state][id="${folder.id}"]`);
    const shortcuts = frame.locator('.windowMainScreen button[title]');
    await expect(shortcuts).toHaveCount(folder.items.length);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await expect.poll(async () => shortcuts.evaluateAll(buttons => {
        const missed: string[] = [];
        for (const button of buttons) {
          // Check the inner scroll pane. The outer window can fit even when
          // the shelf, title bar or an adjacent tile covers a control.
          button.scrollIntoView({ block: 'center', behavior: 'instant' });
          const box = button.getBoundingClientRect();
          const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          if (!target || !button.contains(target) || box.width < 32 || box.height < 32
            || button.scrollWidth > button.clientWidth + 1) {
            missed.push(button.getAttribute('title') ?? 'Unnamed shortcut');
          }
        }
        return missed;
      }), { message: `Reachable shortcuts at ${width} by ${height}` }).toEqual([]);
    }
    await expect.poll(() => shortcuts.locator('img').evaluateAll(images =>
      images.filter(image => image instanceof HTMLImageElement && image.naturalWidth > 0).length,
    )).toBe(folder.items.length);
    expect(errors).toEqual([]);
  });
}
