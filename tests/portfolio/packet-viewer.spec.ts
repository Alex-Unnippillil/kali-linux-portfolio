import { expect, test } from '@playwright/test';
import path from 'path';

for (const width of [1440, 390]) {
  test('inspect, filter and export a local capture at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 880 });
    await page.goto('/?app=wireshark');
    const viewer = page.locator('[data-viewer=pcap]');
    await expect(viewer.getByText(/Packets: 48/)).toBeVisible();
    const expression = viewer.getByRole('button', { name: 'Expression…' });
    await expression.press('Enter');
    const popup = viewer.getByRole('dialog', { name: 'Display filters' });
    await expect(popup).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(popup.getByRole('button', { name: 'Clear all filters' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(popup.getByRole('button', { name: 'Close panel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(expression).toBeFocused();
    const filter = viewer.getByLabel('Display filter', { exact: true });
    await filter.fill('tcp.port == 80 && frame.len > 80');
    await expect(viewer.getByText(/Displayed: 8 /)).toBeVisible();
    await viewer.getByText('GET / HTTP/1.1', { exact: true }).click();
    await viewer.getByTitle('tcp.ack_raw', { exact: true }).click();
    await expect(viewer.locator('mark')).toHaveCount(8);
    await viewer.locator('[data-byte="34"]').first().click();
    await expect(viewer.getByTitle('tcp.srcport', { exact: true })).toHaveAttribute('aria-pressed', 'true');
    const download = page.waitForEvent('download');
    await viewer.getByRole('button', { name: 'Export displayed CSV', exact: true }).click();
    const stream = await (await download).createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    expect(Buffer.concat(chunks).toString().split('\r\n')).toHaveLength(9);
    await filter.fill('udp.port == 9999');
    await viewer.getByText('Clear all filters', { exact: true }).click();
    await expect(viewer.getByText(/Displayed: 48 /)).toBeVisible();
    await viewer.getByRole('button', { name: 'File', exact: true }).click();
    await viewer.getByRole('menuitem', { name: 'DNS sample' }).click();
    await expect(viewer.getByText(/Packets: 32/)).toBeVisible();
    const input = viewer.getByLabel('Open capture file');
    await input.setInputFiles({
      name: 'broken.pcap',
      mimeType: 'application/octet-stream',
      buffer: Buffer.alloc(25),
    });
    await expect(viewer.getByRole('alert')).toContainText('Invalid');
    await expect(viewer.getByText(/Packets: 32/)).toBeVisible();
    await input.setInputFiles(path.join(process.cwd(), 'public/samples/wireshark/http.pcap'));
    await expect(viewer.getByText(/Packets: 48/)).toBeVisible();
    await viewer.getByLabel('Packet list', { exact: true }).press('End');
    await expect(viewer.locator('tr[aria-selected=true] td').first()).toHaveText('48');
    const statistics = viewer.getByRole('button', { name: 'Statistics', exact: true });
    await statistics.click();
    if (width > 700) {
      const menu = viewer.getByRole('menu', { name: 'Statistics' });
      const left = await statistics.evaluate((el) => el.getBoundingClientRect().left);
      expect(Math.abs((await menu.evaluate((el) => el.getBoundingClientRect().left)) - left)).toBeLessThan(2);
    }
    await viewer.getByRole('menuitem', { name: 'Traffic insights' }).click();
    await viewer.getByRole('button', { name: 'Focus host 192.0.2.53' }).click();
    await expect(filter).toHaveValue('ip.addr == 192.0.2.53');
    await expect(viewer.getByText(/Displayed: 8 /)).toBeVisible();
    expect(await viewer.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  });
}

test('the direct packet viewer supports keyboard menus and replay', async ({ page }) => {
  await page.goto('/apps/wireshark');
  await expect(page.getByText(/Packets: 48/)).toBeVisible();
  await page.getByRole('button', { name: 'File', exact: true }).press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Packets: 48/)).toBeVisible();
  await expect(page.locator('tr[aria-selected=true] td').first()).toHaveText('1');
  await page.getByRole('button', { name: 'Play displayed packets', exact: true }).click();
  await expect(page.locator('tr[aria-selected=true] td').first()).not.toHaveText('1');
  await page.getByRole('button', { name: 'Stop replay' }).click();
  await expect(page.getByRole('button', { name: 'Play displayed packets', exact: true })).toBeEnabled();
});
