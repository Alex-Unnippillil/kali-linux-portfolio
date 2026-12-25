import { expect, test } from '@playwright/test';
import QRCode from 'qrcode';

test('QR scanner asks on demand, releases video at minimize and decodes a local image', async ({ page }) => {
  await page.addInitScript(() => {
    let requests = 0;
    Object.defineProperty(navigator, 'mediaDevices', { value: {
      getUserMedia: async () => {
        requests++;
        const canvas = document.createElement('canvas');
        const stream = canvas.captureStream(10);
        const track = stream.getVideoTracks()[0];
        document.body.dataset.cameraRequests = String(requests);
        const stop = track.stop.bind(track);
        track.stop = () => { stop(); document.body.dataset.cameraTrack = track.readyState; };
        return stream;
      },
    } });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Denied')) },
    });
  });
  await page.goto('/?app=qr');
  const frame = page.locator('#qr[data-window-state]');
  const start = frame.getByRole('button', { name: 'Start camera' });
  const body = page.locator('body');
  await expect(start).toBeVisible();
  await expect(body).not.toHaveAttribute('data-camera-requests', /.+/);
  const image = frame.getByLabel('QR image file');
  await image.setInputFiles({ name: 'unreadable.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await expect(frame).toContainText('Unable to read this image');
  const text = 'Sample café 42';
  await image.setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: await QRCode.toBuffer(text) });
  await expect(frame.getByText(text, { exact: true })).toBeVisible();
  await frame.getByRole('button', { name: 'Copy result' }).click();
  await expect(frame).toContainText('Clipboard unavailable');
  await expect(body).not.toHaveAttribute('data-camera-requests', /.+/);
  await start.click();
  await expect(body).toHaveAttribute('data-camera-requests', '1');
  await frame.getByRole('button', { name: 'Window minimize' }).click();
  await expect(body).toHaveAttribute('data-camera-track', 'ended');
});

test('portrait scanner keeps image selection clear of results and resets the preview', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?app=qr');
  const app = page.locator('#qr[data-window-state]');
  const image = app.getByLabel('QR image file');
  const sample = { name: 'local.png', mimeType: 'image/png', buffer: await QRCode.toBuffer('Local image') };
  await image.setInputFiles(sample);
  const selected = app.getByRole('img', { name: 'Selected QR image' });
  const result = app.getByRole('img', { name: 'QR preview' });
  await expect(result).toBeVisible();
  const choose = app.getByRole('button', { name: 'Choose image', exact: true });
  const status = app.getByText('QR code decoded', { exact: true });
  const bottom = await status.evaluate(node => node.getBoundingClientRect().bottom);
  expect(await result.evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThan(bottom);
  await choose.click({ trial: true });
  await app.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(selected).toHaveCount(0);
  await expect(result).toHaveCount(0);
  await expect(status).toHaveCount(0);
  await image.setInputFiles(sample);
  await expect(app.getByText('Local image', { exact: true })).toBeVisible();
});

test('direct QR page decodes local images and shows an empty result on an invalid file', async ({ page }) => {
  await page.goto('/apps/qr');
  await page.getByRole('button', { name: 'Scan', exact: true }).click();
  const image = page.getByLabel('QR image file');
  await image.setInputFiles({ name: 'example.png', mimeType: 'image/png', buffer: await QRCode.toBuffer('Local image') });
  await expect(page.getByText('Local image', { exact: true })).toBeVisible();
  await image.setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  await expect(page.getByText('Choose an image file.')).toBeVisible();
});
