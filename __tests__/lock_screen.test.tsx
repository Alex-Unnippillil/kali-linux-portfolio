import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import LockScreen from '../components/screen/lock_screen';
import { SettingsContext } from '../hooks/useSettings';

describe('Portfolio lock screen', () => {
  it.each(['Enter', ' ', 'Escape'])('resumes once with %p and keeps Tab inside the dialog', (key) => {
    const resume = jest.fn();
    render(<LockScreen isLocked unLockScreen={resume} />);
    const dialog = screen.getByRole('dialog', { name: 'Portfolio locked' });
    expect(dialog).toHaveAccessibleDescription(/Enter, Space, or Escape/);
    const button = screen.getByRole('button', { name: 'Resume portfolio' });
    expect(button).toHaveFocus();
    fireEvent.keyDown(button, { key: 'Tab', shiftKey: true });
    fireEvent.keyDown(button, { key: 'F10', shiftKey: true });
    fireEvent.keyDown(button, { key: 'k' });
    expect(button).toHaveFocus();
    expect(resume).not.toHaveBeenCalled();
    fireEvent.keyDown(button, { key });
    fireEvent.click(button);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('accepts a tap anywhere and releases the desktop immediately on resume', () => {
    const resume = jest.fn();
    const { rerender } = render(<LockScreen isLocked unLockScreen={resume} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('img[src="/wallpapers/kali-desktop.jpg"]')).toBeInTheDocument();
    fireEvent.click(dialog);
    expect(resume).toHaveBeenCalledTimes(1);
    rerender(<LockScreen isLocked={false} unLockScreen={resume} />);
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull();
    fireEvent.click(document.body);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('respects custom wallpaper, opacity and clock preferences through midnight', () => {
    jest.useFakeTimers();
    try {
      const now = new Date(2026, 11, 31, 23, 59, 59, 850);
      jest.setSystemTime(now);
      const { unmount } = render(
        <SettingsContext.Consumer>
          {(settings) => (
            <SettingsContext.Provider value={{
              ...settings,
              desktopTheme: {
                ...settings.desktopTheme,
                useKaliWallpaper: false,
                wallpaperUrl: '/wallpapers/wall-2.webp',
              },
              workspacePreferences: {
                ...settings.workspacePreferences,
                clockFormat: '24', showSeconds: true, reduceTransparency: true,
                wallpaperDim: 30, wallpaperFit: 'contain',
              },
            }}>
              <LockScreen isLocked unLockScreen={jest.fn()} />
            </SettingsContext.Provider>
          )}
        </SettingsContext.Consumer>,
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('data-opaque', 'true');
      expect(dialog.querySelector('img[src="/wallpapers/wall-2.webp"]')).toHaveStyle({ objectFit: 'contain' });
      expect(screen.getByTestId('wallpaper-dimming')).toHaveStyle({ opacity: '0.3' });
      const clock = dialog.querySelector('time');
      expect(clock).toHaveAttribute('datetime', now.toISOString());
      expect(clock).toHaveTextContent('23:59:59');
      act(() => { jest.advanceTimersByTime(150); });
      expect(clock).toHaveAttribute('datetime', new Date(2027, 0, 1).toISOString());
      unmount();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
