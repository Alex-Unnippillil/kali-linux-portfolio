import userEvent from '@testing-library/user-event';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import ResourceMonitor from '../components/apps/resource_monitor';

it('can inspect paused frame samples by keyboard with identical chart labels and unavailable measures', async () => {
  const user = userEvent.setup();
  const frames = new Map<number, FrameRequestCallback>();
  let sequence = 0;
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    frames.set(++sequence, callback);
    return sequence;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const tick = (time: number) => {
    const callbacks = Array.from(frames.values());
    frames.clear();
    act(() => callbacks.forEach(fn => fn(time)));
  };
  try {
    render(<ResourceMonitor />);
    const started = performance.now();
    tick(started + 1200);
    tick(started + 3200);
    fireEvent.click(screen.getByText('Pause'));
    expect(frames.size).toBe(0);
    screen.getByText('Recent measurements').focus();
    await user.keyboard('{Enter}');
    const table = screen.getByRole('table', { name: 'Recent browser measurements' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(3);
    const displayed = within(rows[1]).getAllByRole('cell').map(cell => cell.textContent);
    const chartLabels = screen.getAllByRole('figure').map(figure => figure.querySelector('strong')?.textContent);
    expect(displayed).toEqual(chartLabels);
    expect(displayed[1]).toBe('Unavailable');
    expect(displayed[2]).toBe('0.5 FPS');
    await user.tab();
    expect(screen.getByRole('region', { name: 'Measurement history' })).toHaveFocus();
  } finally {
    jest.restoreAllMocks();
  }
});

it('starts without network probes, renders stress particles and stops every frame when paused, minimized or closed', () => {
  let id = 0;
  const frames = new Set<number>();
  const raf = jest.spyOn(window, 'requestAnimationFrame').mockImplementation(() => {
    frames.add(++id);
    return id;
  });
  const cancel = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((key) => { frames.delete(key); });
  const canvas = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  try {
    const { unmount, rerender, container } = render(<ResourceMonitor />);
    expect(screen.getAllByRole('img')).toHaveLength(4);
    expect(screen.getAllByRole('figure')).toHaveLength(4);
    expect(screen.getByRole('status')).toHaveTextContent('Live');
    expect(frames.size).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Stress Test' }));
    expect(container.querySelectorAll('.pointer-events-none')).toHaveLength(40);
    expect(frames.size).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(frames.size).toBe(0);
    expect(screen.getByRole('status')).toHaveTextContent('Paused');
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(frames.size).toBe(2);
    rerender(<ResourceMonitor windowMeta={{ isMinimized: true }} />);
    expect(frames.size).toBe(0);
    rerender(<ResourceMonitor windowMeta={{ isMinimized: false }} />);
    expect(frames.size).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Stop Stress' }));
    expect(container.querySelectorAll('.pointer-events-none')).toHaveLength(0);
    unmount();
    expect(frames.size).toBe(0);
  } finally {
    raf.mockRestore();
    cancel.mockRestore();
    canvas.mockRestore();
  }
});
