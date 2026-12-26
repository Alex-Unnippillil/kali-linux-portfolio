import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import MetasploitApp from '../components/apps/metasploit';

import modules from '../components/apps/metasploit/modules.json';
import ConsolePane from '../components/apps/metasploit/ConsolePane';

const example = modules.find(item => item.transcript && item.doc)!;
const originalFetch = global.fetch;
const renderDemo = async () => {
  await act(async () => { render(<MetasploitApp demoMode />); });
};

describe('Metasploit app', () => {
  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      json: async () => ({ loot: [], notes: [] }),
    });
    localStorage.clear();
  });

  it('does not call module API in demo mode', async () => {
    await renderDemo();
    await screen.findByText('Run Demo');
    expect(global.fetch).toHaveBeenCalledWith('/fixtures/metasploit_loot.json');
    expect(global.fetch).not.toHaveBeenCalledWith('/api/metasploit');
  });

  it('shows transcript when module selected', async () => {
    await renderDemo();
    const moduleEl = screen.getByRole('button', {
      name: `Select module ${example.name}`,
    });
    fireEvent.click(moduleEl);
    expect(screen.getByText(/Exploit completed/, { selector: 'pre' })).toHaveTextContent(example.transcript!.replace(/\s+/g, ' '));
  });

  it('shows module docs in sidebar', async () => {
    await renderDemo();
    const moduleEl = screen.getByRole('button', {
      name: `Select module ${example.name}`,
    });
    fireEvent.click(moduleEl);
    expect(
      screen.getByText(example.doc!),
    ).toBeInTheDocument();
  });

  it('shows legal banner', async () => {
    await renderDemo();
    expect(
      screen.getByText(/authorized security testing and educational use only/i)
    ).toBeInTheDocument();
  });

  it('outputs demo logs', async () => {
    await renderDemo();
    fireEvent.click(screen.getByText('Run Demo'));
    expect(screen.getByText('Recorded demo')).toBeVisible();
    for (const line of example.transcript!.split('\n').filter(Boolean)) {
      expect(screen.getByText(line.trim(), { selector: 'span' })).toBeVisible();
    }
    expect(screen.getByText(/Demo complete/)).toBeVisible();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('toggles loot viewer', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      json: async () => ({
        loot: [{ host: '10.0.0.2', data: 'secret' }],
        notes: [{ host: '10.0.0.2', note: 'priv user' }],
      }),
    });
    await renderDemo();
    fireEvent.click(screen.getByText('Toggle Loot/Notes'));
    expect(await screen.findByText(/10.0.0.2: secret/)).toBeInTheDocument();
    expect(screen.getByText(/priv user/)).toBeInTheDocument();
  });

  it('keeps captions and progress together when pausing, stepping, then resuming with reduced motion', async () => {
    jest.useFakeTimers();
    const motion = jest.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn(),
    } as unknown as MediaQueryList);
    try {
      await renderDemo();
      const step = (count: number) => {
        expect(screen.getByText(`Step ${count} of 5`)).toBeVisible();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(count * 20));
        expect(screen.getByRole('log').querySelectorAll('li')).toHaveLength(count);
      };
      fireEvent.click(screen.getByText('Replay Mock Exploit'));
      fireEvent.click(screen.getByText('Pause replay'));
      act(() => { jest.advanceTimersByTime(3000); });
      step(1);
      fireEvent.click(screen.getByText('Step forward'));
      act(() => { jest.advanceTimersByTime(2000); });
      step(2);
      fireEvent.click(screen.getByText('Resume replay'));
      act(() => { jest.advanceTimersByTime(1000); });
      step(3);
      fireEvent.click(screen.getByText('Cancel replay'));
      expect(screen.queryByRole('progressbar')).toBeNull();
    } finally {
      motion.mockRestore();
    }
  });

  it('logs loot during replay', async () => {
    jest.useFakeTimers();
    await renderDemo();
    fireEvent.click(screen.getByText('Replay Mock Exploit'));
    for (let i = 0; i < 4; i++) {
      await act(async () => { jest.advanceTimersByTime(1000); });
    }
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(
      await screen.findByText('10.0.0.3: ssh-creds.txt')
    ).toBeInTheDocument();
    jest.useRealTimers();
  });
});

test('canceling the mock replay removes progress and prevents delayed captions', async () => {
  jest.useFakeTimers();
  global.fetch = jest.fn().mockResolvedValue({json: async () => ({ loot: [], notes: [] })});
  try {
    await renderDemo();
    fireEvent.click(screen.getByText('Replay Mock Exploit'));
    fireEvent.click(screen.getByText('Cancel replay'));
    await act(async () => { jest.advanceTimersByTime(6000); });
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('10.0.0.3: ssh-creds.txt')).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
    global.fetch = originalFetch;
  }
});

test('reports a denied copy without losing the line', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: jest.fn().mockRejectedValue(new Error('Denied')) } });
  try {
    render(<ConsolePane output="Example line" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy line' }));
    expect(await screen.findByText(/Clipboard unavailable/)).toBeVisible();
    expect(screen.getByText('Example line')).toBeVisible();
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  }
});