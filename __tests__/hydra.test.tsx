import React from 'react';
import { render, fireEvent, screen, act } from '@testing-library/react';
import HydraApp from '../components/apps/hydra';

describe('Hydra wordlists', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists added wordlists in localStorage', async () => {
    class MockFileReader {
      onload: ((e: any) => void) | null = null;
      readAsText() {
        if (this.onload) this.onload({ target: { result: 'user\n' } });
      }
    }
    // @ts-ignore
    global.FileReader = MockFileReader;

    const file = new File(['user\n'], 'users.txt', { type: 'text/plain' });
    const { unmount } = render(<HydraApp />);
    fireEvent.change(screen.getByTestId('user-file-input'), {
      target: { files: [file] },
    });

    await screen.findByText('users.txt', { selector: 'li' });
    unmount();
    render(<HydraApp />);
    expect(screen.getAllByText('users.txt').length).toBeGreaterThan(0);
  });
});

it('pauses the standalone account protection lesson and explains its stop without a request', () => {
  localStorage.clear();
  jest.useFakeTimers();
  const requests = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
  try {
    render(<HydraApp />);
    fireEvent.click(screen.getByText('Play lesson'));
    fireEvent.click(screen.getByText('Pause lesson'));
    act(() => { jest.advanceTimersByTime(12000); });
    expect(screen.getByText(/Playback paused/)).toHaveTextContent('fictional account');
    fireEvent.click(screen.getByText('Resume lesson'));
    act(() => { jest.advanceTimersByTime(4000); });
    expect(screen.getByText(/service slows/)).toBeVisible();
    act(() => { jest.advanceTimersByTime(4000); });
    expect(screen.getByText(/Playback stopped at the simulated lockout/)).toBeVisible();
    expect(screen.getByText('Replay lesson')).toBeEnabled();
    expect(requests).not.toHaveBeenCalled();
  } finally {
    requests.mockRestore();
    jest.useRealTimers();
  }
});

describe('Hydra target validation', () => {
  it('disables run button for empty or malformed targets', () => {
    render(<HydraApp />);
    const targetInput = screen.getByPlaceholderText('192.168.0.1');
    const runBtn = screen.getByText('Run Hydra');
    expect(runBtn).toBeDisabled();

    fireEvent.change(targetInput, { target: { value: 'not a host' } });
    expect(runBtn).toBeDisabled();

    fireEvent.change(targetInput, { target: { value: '1.2.3.4' } });
    expect(runBtn).not.toBeDisabled();
  });
});

describe('Hydra pause and resume', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'hydraUserLists',
      JSON.stringify([{ name: 'u', content: 'a' }])
    );
    localStorage.setItem(
      'hydraPassLists',
      JSON.stringify([{ name: 'p', content: 'b' }])
    );
  });

  it('pauses and resumes cracking progress', async () => {
    let runResolve: Function = () => {};
    // @ts-ignore
    global.fetch = jest.fn((url, options) => {
      if (options && options.body && options.body.includes('action')) {
        return Promise.resolve({ json: async () => ({}) });
      }
      return new Promise((resolve) => {
        runResolve = () => resolve({ json: async () => ({ output: '' }) });
      });
    });

    render(<HydraApp />);
    fireEvent.change(screen.getByPlaceholderText('192.168.0.1'), {
      target: { value: '1.1.1.1' },
    });
    fireEvent.click(screen.getByText('Run Hydra'));

    const pauseBtn = await screen.findByTestId('pause-button');
    fireEvent.click(pauseBtn);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/hydra',
      expect.objectContaining({ body: JSON.stringify({ action: 'pause' }) })
    );

    const resumeBtn = await screen.findByTestId('resume-button');
    fireEvent.click(resumeBtn);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/hydra',
      expect.objectContaining({ body: JSON.stringify({ action: 'resume' }) })
    );

    await act(async () => {
      runResolve();
    });
  });
});

describe('Hydra session restore', () => {
  beforeEach(() => {
    localStorage.setItem(
      'hydraUserLists',
      JSON.stringify([{ name: 'u', content: 'a' }])
    );
    localStorage.setItem(
      'hydraPassLists',
      JSON.stringify([{ name: 'p', content: 'b' }])
    );
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('resumes attack from saved session', async () => {
    let runResolve: Function = () => {};
    // @ts-ignore
    global.fetch = jest.fn((url, options) => {
      if (options && options.body) {
        try {
          const payload = JSON.parse(options.body as string);
          if (payload.action === 'resume') {
            return Promise.resolve({ json: async () => ({ output: '' }) });
          }
        } catch {
          // ignore malformed JSON in tests
        }
      }
      return new Promise((resolve) => {
        runResolve = () => resolve({ json: async () => ({ output: '' }) });
      });
    });

    const { unmount } = render(<HydraApp />);
    fireEvent.change(screen.getByPlaceholderText('192.168.0.1'), {
      target: { value: '1.1.1.1' },
    });
    fireEvent.click(screen.getByText('Run Hydra'));
    expect(localStorage.getItem('hydra/session')).toBeTruthy();

    unmount();
    render(<HydraApp />);

    const resumeCall = (global.fetch as jest.Mock).mock.calls.find((call) => {
      const options = call[1];
      if (!options || !options.body) return false;
      try {
        const payload = JSON.parse(options.body as string);
        return payload.action === 'resume';
      } catch {
        return false;
      }
    });

    expect(resumeCall).toBeTruthy();

    if (resumeCall) {
      const resumeOptions = resumeCall[1];
      const resumePayload = JSON.parse(resumeOptions.body as string);
      expect(resumePayload).toMatchObject({ action: 'resume' });
    }

    await act(async () => {
      runResolve();
    });
  });
});
