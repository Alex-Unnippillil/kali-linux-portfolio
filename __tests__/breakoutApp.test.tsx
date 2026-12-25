import { fireEvent, render, screen } from '@testing-library/react';
import Breakout from '../components/apps/breakout';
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
