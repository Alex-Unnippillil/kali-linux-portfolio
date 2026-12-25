import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';

for (const support of ['worker', 'no OffscreenCanvas']) {
  test(`QR preview decodes the latest edit with ${support}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(mode => {
      if (mode === 'no OffscreenCanvas') Reflect.deleteProperty(window, 'OffscreenCanvas');
      Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
    }, support);
    await page.goto('/?app=qr');
    const app = page.locator('[id="qr"][data-window-state]');
    await app.getByRole('button', { name: /generate/i }).click();
    const input = app.getByLabel('QR content');
    await input.fill('first');
    await input.fill('Test café 42');
    await app.getByLabel('Invert colors').check();
    const preview = app.getByAltText('Generated QR preview');
    await expect(preview).toHaveAttribute('src', /^data:image\/png/);
    const { pixels, width, height } = await preview.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      return { pixels: Array.from(data), width, height };
    });
    expect(jsQR(new Uint8ClampedArray(pixels), width, height)?.data).toBe('Test café 42');
    await expect(app.getByRole('button', { name: 'Download SVG' })).toBeEnabled();
    expect(errors).toEqual([]);
  });
}
