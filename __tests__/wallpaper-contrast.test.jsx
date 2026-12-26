import React from 'react';
import { act, render } from '@testing-library/react';
import fs from 'node:fs';
import sharp from 'sharp';
import BackgroundImage from '../components/util-components/background-image';

jest.mock('../hooks/useSettings', () => ({
  useSettings: () => ({ workspacePreferences: { wallpaperFit: 'cover', wallpaperDim: 0 } }),
}));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('built-in wallpapers match the measured contrast threshold without canvas readback', async () => {
  const probe = jest.spyOn(window, 'Image').mockImplementation(() => document.createElement('img'));
  const { container, rerender } = render(<BackgroundImage theme={{}} />);
  const wallpapers = fs.readdirSync('public/wallpapers').filter(file => file.endsWith('.webp'));
  expect(wallpapers.length).toBeGreaterThan(0);
  for (const file of wallpapers) {
    // Recalculate using the same 64px sample and stride as the custom image path.
    const pixels = await sharp('public/wallpapers/' + file)
      .resize(64, 64, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
    const sum = [0, 0, 0];
    let count = 0;
    for (let offset = 0; offset < pixels.length; offset += 20) {
      sum.forEach((_, channel) => { sum[channel] += pixels[offset + channel]; });
      count++;
    }
    const [r, g, b] = sum.map(value => value / count / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const contrast = 1.05 / (0.05 + 0.2126 * r + 0.7152 * g + 0.0722 * b);
    rerender(<BackgroundImage theme={{ wallpaperUrl: '/wallpapers/' + file }} />);
    expect(container.querySelector('[data-wallpaper-overlay]') !== null).toBe(contrast < 4.5);
  }
  expect(probe).not.toHaveBeenCalled();
});

test('a custom wallpaper keeps readable labels when the browser denies pixel access', () => {
  jest.useFakeTimers();
  const getImageData = jest.fn(() => { throw new DOMException('Canvas unavailable', 'InvalidStateError'); });
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: jest.fn(), getImageData });
  const image = new Image();
  jest.spyOn(window, 'Image').mockImplementation(() => image);
  const { container, rerender } = render(<BackgroundImage theme={{ wallpaperUrl: '/custom.png' }} />);
  act(() => {
    image.onload(new Event('load'));
    jest.runOnlyPendingTimers();
  });
  expect(getImageData).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[data-wallpaper-overlay]')).toBeInTheDocument();
  rerender(<BackgroundImage theme={{ wallpaperUrl: '/wallpapers/wall-2.webp' }} />);
  expect(container.querySelector('[data-wallpaper-overlay]')).not.toBeInTheDocument();
});
