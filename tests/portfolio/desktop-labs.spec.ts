import { expect, test } from '@playwright/test';
import { desktopLabs } from '../../data/desktopLabs';

test('every numbered topic launches its featured activity and preserves the menu keyboard path', async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  for (const lab of desktopLabs) {
    await page.getByRole('button', { name: 'Applications menu', exact: true }).click();
    const menu = page.locator('#desktop-applications-menu');
    const topic = menu.locator('[data-category="topic-' + lab.topic + '"]');
    await topic.click();
    const first = menu.locator('button[data-app-id]').first();
    await expect(first).toHaveAttribute('data-app-id', lab.id);
    await expect(first).toHaveText(lab.title);
    const rows = await menu.locator('button[data-app-id]').evaluateAll(buttons => buttons.map(button => {
      const label = button.querySelector('span')!;
      const icon = button.querySelector('img')!;
      return [button.parentElement!.offsetHeight, icon.width, icon.height, getComputedStyle(label).fontWeight];
    }));
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every(row => row.join() === rows[0].join())).toBe(true);
    await topic.press('ArrowRight');
    await expect(first).toBeFocused();
    await first.press('Enter');
    const frame = page.locator('[data-window-state][id="' + lab.id + '"]');
    const activity = frame.locator('[data-lab]');
    await expect(activity.getByRole('heading', { name: lab.title, exact: true })).toBeVisible();
    if (lab.kind === 'review') {
      await activity.getByRole('button', { name: 'Flag', exact: true }).click();
      await expect(activity.getByText('1 / 4')).toBeVisible();
    } else if (lab.kind === 'chart') {
      const samples = activity.getByRole('radio');
      await samples.first().click();
      await expect(samples.first()).toBeChecked();
      await samples.first().press('ArrowRight');
      await expect(samples.nth(1)).toBeChecked();
    } else if (lab.kind === 'planner') {
      await activity.getByRole('spinbutton').first().fill('');
      await expect(activity.getByText(/Check the highlighted/)).toBeVisible();
    } else {
      await activity.getByRole('checkbox').first().click();
    }
    await activity.getByRole('button', { name: 'Reset sample' }).click();
    await expect(activity.getByText('Sample restored.')).toHaveCount(1);
    await expect(activity.locator('[aria-invalid="true"]')).toHaveCount(0);
    await frame.getByRole('button', { name: 'Window close', exact: true }).click();
    await expect(frame).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('a phone opens the lab planner and can resume a changed estimate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=lab-planner');
  const planner = page.locator('[data-lab="lab-planner"]');
  await planner.getByRole('button', { name: 'Classroom' }).click();
  await expect(planner.getByText('20', { exact: true })).toBeVisible();
  await expect.poll(() => planner.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Lock portfolio session' }).click();
  await page.getByRole('button', { name: 'Resume portfolio' }).press('Enter');
  await expect(planner.getByText('20', { exact: true })).toBeVisible();
});
