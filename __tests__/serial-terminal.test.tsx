import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SerialTerminalApp from '../components/apps/serial-terminal';

describe('SerialTerminalApp', () => {
  it('shows enhanced terminal controls even when serial is unsupported', () => {
    render(<SerialTerminalApp />);

    expect(screen.getByRole('button', { name: /connect/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /clear output/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/baud/i)).toHaveValue('9600');
    expect(screen.getByLabelText(/auto-scroll/i)).toBeChecked();
    expect(screen.getByText(/bytes received: 0/i)).toBeInTheDocument();
    expect(screen.getByText(/web serial api not supported/i)).toBeInTheDocument();
  });

  it('previews and clears local UTF-8 data without opening a port', async () => {
    const user = userEvent.setup();
    render(<SerialTerminalApp />);
    await user.click(screen.getByRole('button', { name: 'Load sample' }));
    const output = screen.getByLabelText('Serial output').textContent!;
    expect(output).toContain('21.8 °C');
    expect(screen.getByText('Bytes received: ' + new TextEncoder().encode(output).byteLength)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Sample data');
    await user.click(screen.getByRole('button', { name: 'Clear Output' }));
    expect(screen.getByText('Bytes received: 0')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Disconnected');
  });

  it('freezes sample lines, catches up in order and cancels queued lines on clear', () => {
    jest.useFakeTimers();
    try {
      render(<SerialTerminalApp />);
      fireEvent.click(screen.getByText('Load sample'));
      const output = screen.getByLabelText('Serial output');
      const start = output.textContent!;
      fireEvent.click(screen.getByText('Pause display'));
      act(() => { jest.advanceTimersByTime(2100); });
      expect(output.textContent).toBe(start);
      fireEvent.click(screen.getByText('Resume display'));
      expect(output.textContent).toMatch(/21.9[^]*22.0[^]*22.1/);
      fireEvent.click(screen.getByText('Clear Output'));
      act(() => { jest.advanceTimersByTime(2000); });
      expect(output).toHaveTextContent('No data');
    } finally {
      jest.useRealTimers();
    }
  });

  it('allows changing baud rate while disconnected', async () => {
    const user = userEvent.setup();
    render(<SerialTerminalApp />);

    await user.selectOptions(screen.getByLabelText(/baud/i), '115200');

    expect(screen.getByText(/baud: 115200/i)).toBeInTheDocument();
  });
});

describe('SerialTerminalApp stream lifetime', () => {
  const previousSerial = Object.getOwnPropertyDescriptor(navigator, 'serial');

  afterEach(() => {
    if (previousSerial) Object.defineProperty(navigator, 'serial', previousSerial);
    else Reflect.deleteProperty(navigator, 'serial');
  });

  function installPort() {
    let end: () => void;
    const pending = new Promise(resolve => { end = () => resolve({ done: true }); });
    const reader = {
      read: jest.fn()
        .mockResolvedValueOnce({ value: new Uint8Array([0xe2]), done: false })
        .mockResolvedValueOnce({ value: new Uint8Array([0x82, 0xac]), done: false })
        .mockReturnValue(pending),
      cancel: jest.fn(async () => end()),
      releaseLock: jest.fn(),
    };
    const port = {
      open: jest.fn(async () => {}),
      close: jest.fn(async () => {
        expect(reader.releaseLock).toHaveBeenCalled();
      }),
      readable: { getReader: () => reader },
    };
    const serial = Object.assign(new EventTarget(), { requestPort: jest.fn(async () => port) });
    Object.defineProperty(navigator, 'serial', { configurable: true, value: serial });
    return { port, reader, serial };
  }

  it('counts raw bytes even when a UTF-8 character spans multiple reads', async () => {
    const { reader, port } = installPort();
    const user = userEvent.setup();
    render(<SerialTerminalApp />);
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('€')).toBeInTheDocument();
    expect(screen.getByText('Bytes received: 3')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(port.close).toHaveBeenCalledTimes(1));
    expect(reader.cancel).toHaveBeenCalledTimes(1);
    expect(reader.releaseLock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Connect' })).toBeEnabled();
  });

  it('cancels a pending read and closes its port on unmount', async () => {
    const { reader, port } = installPort();
    const user = userEvent.setup();
    const { unmount } = render(<SerialTerminalApp />);
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await screen.findByText('€');
    unmount();
    await waitFor(() => expect(port.close).toHaveBeenCalledTimes(1));
    expect(reader.cancel).toHaveBeenCalledTimes(1);
    expect(reader.releaseLock).toHaveBeenCalledTimes(1);
  });

  it('never opens a port selected after close', async () => {
    const { serial, port } = installPort();
    let grant!: (port: Awaited<ReturnType<typeof serial.requestPort>>) => void;
    serial.requestPort.mockReturnValueOnce(new Promise(resolve => { grant = resolve; }));
    const user = userEvent.setup();
    const { unmount } = render(<SerialTerminalApp />);
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    expect(screen.getByRole('button', { name: /connect/i })).toBeDisabled();
    unmount();
    await act(async () => grant(port));
    expect(port.open).not.toHaveBeenCalled();
  });
});
