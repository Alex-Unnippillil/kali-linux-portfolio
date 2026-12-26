import { fireEvent, render, screen } from '@testing-library/react';
import BackgroundImage from '../components/util-components/background-image';
import { useSettings } from '../hooks/useSettings';
import { WORKSPACE_DEFAULTS } from '../lib/settings/model';

jest.mock('../hooks/useSettings', () => ({ useSettings: jest.fn() }));

function preferences(overrides = {}) {
  jest.mocked(useSettings).mockReturnValue({
    workspacePreferences: { ...WORKSPACE_DEFAULTS, ...overrides },
  } as ReturnType<typeof useSettings>);
}

test('Kali displays the full artwork without automatic contrast sampling, zoom or dimming', () => {
  preferences();
  const sampler = jest.spyOn(window, 'Image');
  try {
    render(<BackgroundImage theme={{ useKaliWallpaper: true, fallbackWallpaperUrl: '/alternate.webp' }} />);
    expect(screen.getByAltText('')).toHaveAttribute('src', '/wallpapers/kali-desktop.jpg');
    expect(screen.getByAltText('')).toHaveStyle({ objectFit: 'cover' });
    expect(screen.getByAltText('').style.transform).toBe('');
    expect(screen.getByTestId('wallpaper-dimming')).toHaveStyle({ opacity: '0' });
    expect(sampler).not.toHaveBeenCalled();
  } finally {
    sampler.mockRestore();
  }
});

test('the selected fit and dimming survive switching from a custom image with a failed source', () => {
  preferences({ wallpaperFit: 'contain', wallpaperDim: 35 });
  const { rerender } = render(
    <BackgroundImage theme={{ wallpaperUrl: '/missing.webp', fallbackWallpaperUrl: '/alternate.webp' }} />,
  );
  fireEvent.error(screen.getByAltText(''));
  expect(screen.getByAltText('')).toHaveAttribute('src', '/alternate.webp');
  rerender(<BackgroundImage theme={{ useKaliWallpaper: true }} />);
  expect(screen.getByAltText('')).toHaveStyle({ objectFit: 'contain' });
  expect(screen.getByTestId('wallpaper-dimming')).toHaveStyle({ opacity: '0.35' });
});
