import { act, fireEvent, render, screen } from '@testing-library/react';
import Breakout, { createBricks } from '../components/apps/breakout';
import BreakoutEditor from '../components/apps/breakoutEditor';
import BreakoutLevels from '../components/apps/breakoutLevels';

test('a blank draft stays editable but cannot advance levels automatically', () => {
  const onLoad = jest.fn();
  render(<BreakoutEditor onLoad={onLoad} />);
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  const play = screen.getByRole('button', { name: 'Play' });
  expect(play).toBeDisabled();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Cell 1-1' }), { key: 'Enter' });
  expect(play).toBeEnabled();
  fireEvent.click(play);
  expect(onLoad).toHaveBeenCalledWith(expect.any(Array), 'level1');
  expect(onLoad.mock.calls[0][0][0][0]).toBe(1);
});

test('saved empty layouts are not playable and are preserved for the editor', () => {
  const onSelect = jest.fn();
  localStorage.setItem('breakout-level:empty', '[]');
  try {
    render(<BreakoutLevels onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'empty' }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('empty');
    expect(localStorage.getItem('breakout-level:empty')).toBe('[]');
  } finally {
    localStorage.removeItem('breakout-level:empty');
  }
});

test('loads the level picker, starts play and handles pause only in the focused window', () => {
  const context = document.createElement('canvas').getContext('2d');
  const draw = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    ...context,
    quadraticCurveTo: jest.fn(),
    createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() })),
  } as unknown as CanvasRenderingContext2D);
  try {
    const { rerender } = render(<Breakout />);
    expect(screen.getByLabelText('Breakout game canvas')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByRole('dialog')).toHaveTextContent('Resume');
    rerender(<Breakout windowMeta={{ isFocused: false }} />);
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.getByRole('dialog')).toHaveTextContent('Resume');
  } finally {
    draw.mockRestore();
  }
});

test.each([
  ['Classic Wall', 30],
  ['Checkerboard', 25],
] as const)('%s preview matches the first playable frame', (name, count) => {
  const gradient = jest.fn(() => ({ addColorStop: jest.fn() }));
  const draw = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    ...document.createElement('canvas').getContext('2d'),
    quadraticCurveTo: jest.fn(),
    createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() })),
    createLinearGradient: gradient,
  } as unknown as CanvasRenderingContext2D);
  jest.useFakeTimers();
  try {
    render(<Breakout />);
    const preview = screen.getByRole('button', { name });
    expect(preview).toHaveAccessibleDescription(count + ' bricks');
    const cells = Array.from(preview.querySelectorAll('.grid > span'), (cell) =>
      cell.classList.contains('bg-slate-900') ? 0 : 1,
    );
    expect(cells).toHaveLength(50);
    const grid = Array.from({ length: 5 }, (_, r) => cells.slice(r * 10, (r + 1) * 10));
    const expected = createBricks(grid);
    expect(expected).toHaveLength(count);

    fireEvent.click(preview);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Breakout game canvas')).toHaveAccessibleDescription(
      new RegExp('^' + count + ' bricks left'),
    );
    gradient.mockClear();
    act(() => jest.advanceTimersByTime(16));
    // One gradient per brick, then the paddle.
    expect(gradient).toHaveBeenCalledTimes(count + 1);
    expect(gradient.mock.calls.slice(0, count)).toEqual(
      expected.map(({ x, y, h }) => [x, y, x, y + h]),
    );
  } finally {
    jest.useRealTimers();
    draw.mockRestore();
  }
});
