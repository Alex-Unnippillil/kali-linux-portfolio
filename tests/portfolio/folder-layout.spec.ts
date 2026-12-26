import { toolkit } from '../../data/toolkit';
import { expect, test } from '@playwright/test';
import { desktopLabs } from '../../data/desktopLabs';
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
    const games = folder.id === 'desktop-folder-games';
    const expected = folder.items.map(id => {
      if (toolkit.some(tool => tool.id === id)) return '/themes/Kali/tools/' + id + '.svg';
      const lab = desktopLabs.find(tool => tool.id === id);
      if (lab) return '/themes/Kali/desktop/' + lab.topic + '.svg';
      return games ? '/games/arcade/' + id + '.webp' : '/apps/collection/' + id.replace('/', '-') + '.webp';
    });
    await expect.poll(() => shortcuts.locator('img').evaluateAll(images => images.map(image =>
      image instanceof HTMLImageElement && (image.currentSrc.endsWith('.svg')
        ? image.naturalWidth > 0 && image.naturalHeight > 0
        : image.naturalWidth === 544 && image.naturalHeight === 320)
        ? new URL(image.currentSrc).pathname : null,
    ))).toEqual(expect.arrayContaining(expected));

    await page.setViewportSize({ width: 390, height: 844 });
    const search = frame.getByRole('searchbox');
    const categories = frame.getByRole('group', { name: /categories/ }).getByRole('button');
    const titles = (await shortcuts.allTextContents()).sort();
    const filtered: string[] = [];
    for (const category of (await categories.all()).slice(1)) {
      await expect(category).toBeInViewport({ ratio: 0.99 });
      await category.click();
      await expect(category).toHaveAttribute('aria-pressed', 'true');
      filtered.push(...await shortcuts.allTextContents());
    }
    expect(filtered.sort()).toEqual(titles);
    await search.fill('no-such-shortcut');
    await expect(shortcuts).toHaveCount(0);
    await search.press('Escape');
    await expect(shortcuts).toHaveCount(folder.items.length);
    await search.fill(titles[0]);
    await search.press('ArrowDown');
    await expect(shortcuts.first()).toBeFocused();
    await expect(shortcuts.first()).toHaveText(titles[0]);
    expect(errors).toEqual([]);
  });
}
