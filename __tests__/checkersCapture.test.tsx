import { fireEvent, render, screen } from '@testing-library/react';
import Checkers from '../components/apps/checkers';

jest.mock('../games/checkers/logic', () => {
  const logic = jest.requireActual<typeof import('../games/checkers/logic')>('../games/checkers/logic');
  return {
    ...logic,
    createGameState: () => {
      const game = logic.createGameState('forced');
      game.board.forEach(row => row.fill(null));
      game.board[5][0] = { color: 'red', king: false };
      game.board[5][2] = { color: 'red', king: false };
      game.board[4][3] = { color: 'black', king: false };
      return game;
    },
  };
});

test('a required jump rejects the wrong piece and identifies the eligible starter', () => {
  const canvas = document.createElement('canvas').getContext('2d')!;
  canvas.strokeRect = jest.fn();
  const context = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvas);
  try {
    render(<Checkers />);
    const board = screen.getByLabelText('Checkers board');
    fireEvent.keyDown(board, { key: 'Enter' });
    expect(screen.getByText(/Capture required.*C3/)).toBeVisible();
    expect(canvas.strokeRect).toHaveBeenCalledWith(103, 253, 44, 44);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    for (const key of ['ArrowRight', 'ArrowRight', 'Enter']) fireEvent.keyDown(board, { key });
    expect(screen.getByText('Choose a mint dot to move.')).toBeVisible();
  } finally {
    context.mockRestore();
  }
});
