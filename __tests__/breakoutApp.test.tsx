import { fireEvent, render, screen } from '@testing-library/react';
import Breakout from '../components/apps/breakout';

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
