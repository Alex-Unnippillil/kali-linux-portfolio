import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import BootingScreen, { BootSplash } from '../components/screen/booting_screen';
import { SettingsContext } from '../hooks/useSettings';

describe('Kali startup', () => {
  it('keeps the initial splash and shell loading state consistent and indeterminate', () => {
    const { rerender } = render(<BootSplash />);
    const splash = screen.getByRole('status');
    expect(splash).toHaveAttribute('aria-busy', 'true');
    expect(splash).toHaveTextContent('Starting Kali desktop');
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<BootingScreen visible isShutDown={false} />);
    expect(screen.getByRole('status').textContent).toBe(splash.textContent);
  });

  it('removes progress immediately on readiness and does not retain background timers', () => {
    jest.useFakeTimers();
    try {
      const { rerender } = render(<BootingScreen visible isShutDown={false} />);
      const surface = screen.getByRole('status');
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      rerender(<BootingScreen visible={false} isShutDown={false} />);
      expect(surface).toHaveAttribute('hidden');
      expect(surface).toHaveAttribute('aria-busy', 'false');
      expect(screen.queryByRole('progressbar', { hidden: true })).toBeNull();
      expect(jest.getTimerCount()).toBe(0);
      rerender(<BootingScreen visible isShutDown={false} />);
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the status visible without motion when the setting is on', () => {
    render(
      <SettingsContext.Consumer>
        {(settings) => (
          <SettingsContext.Provider value={{ ...settings, reducedMotion: true }}>
            <BootingScreen visible isShutDown={false} />
          </SettingsContext.Provider>
        )}
      </SettingsContext.Consumer>,
    );
    expect(screen.getByRole('status')).toHaveAttribute('data-reduced-motion', 'true');
    expect(screen.getByRole('progressbar')).toBeVisible();
  });

  it('gives power off precedence, focuses Start and hands control back to the shell', () => {
    const turnOn = jest.fn();
    const { rerender } = render(<BootingScreen visible isShutDown turnOn={turnOn} />);
    expect(screen.getByText('Desktop powered off')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByText(/starting kali desktop/i)).toBeNull();
    const start = screen.getByRole('button', { name: 'Start Kali desktop' });
    expect(start).toHaveFocus();
    fireEvent.click(start);
    expect(turnOn).toHaveBeenCalledTimes(1);
    rerender(<BootingScreen visible isShutDown={false} turnOn={turnOn} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('progressbar')).toBeVisible();
  });
});
