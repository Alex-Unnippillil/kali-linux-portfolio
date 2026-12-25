import { test, expect } from '@playwright/test';

test.describe('browser API fallbacks', () => {
  test('renders and plays Car Racer when OffscreenCanvas is unsupported', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => { Reflect.deleteProperty(window, 'OffscreenCanvas'); });
    await page.goto('/?app=car-racer');

    const racer = page.locator('[id="car-racer"][data-window-state]');
    const track = racer.getByLabel('Three-lane race track');
    await expect(track).toBeVisible();
    expect(await page.evaluate(() => 'OffscreenCanvas' in window)).toBe(false);
    await racer.getByRole('button', { name: 'Start', exact: true }).click();
    await expect.poll(() => track.evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext('2d');
      return context?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3];
    })).toBeGreaterThan(0);
    await racer.getByRole('button', { name: 'Pause' }).click();
    await expect(racer.getByText('Paused', { exact: true })).toBeVisible();
    await racer.getByRole('button', { name: 'Resume' }).click();
    await expect(racer.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test('retains native local video controls when PiP is unsupported', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(document, 'pictureInPictureEnabled', { value: false });
      Object.defineProperty(window, 'documentPictureInPicture', { value: undefined });
      Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestPictureInPicture');
    });
    await page.goto('/video-gallery');
    const picker = page.getByLabel('Preview local video');
    await expect(picker).toBeVisible();

    // Produce a tiny silent clip in a format the current browser can encode.
    const clip = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const context = canvas.getContext('2d')!;
      const stream = canvas.captureStream(10);
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const stopped = new Promise<void>(resolve => { recorder.onstop = () => resolve(); });
      recorder.ondataavailable = event => chunks.push(event.data);
      recorder.start();
      for (const color of ['navy', 'blue', 'teal']) {
        context.fillStyle = color;
        context.fillRect(0, 0, 32, 32);
        await new Promise(resolve => setTimeout(resolve, 120));
      }
      recorder.stop();
      await stopped;
      stream.getTracks().forEach(track => track.stop());
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      return { mimeType: chunks[0].type.split(';')[0], bytes: Array.from(bytes) };
    });
    await picker.setInputFiles({
      name: `preview.${clip.mimeType.split('/')[1]}`,
      mimeType: clip.mimeType,
      buffer: Buffer.from(clip.bytes),
    });
    const video = page.locator('video');
    await expect(video).toHaveAttribute('src', /^blob:/);
    await expect(video).toBeVisible();
    await expect(video).toHaveJSProperty('controls', true);
    await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.videoWidth)).toBe(32);
    await expect(page.getByRole('button', { name: /PiP/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close video' }).click();
    await expect(video).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
