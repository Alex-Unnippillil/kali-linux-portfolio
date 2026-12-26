import { fireEvent, render, screen } from '@testing-library/react';
import ResourceMonitor from '../components/apps/resource_monitor';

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
