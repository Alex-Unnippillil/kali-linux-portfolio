import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import VariantTable, { type Sessions } from '../components/apps/solitaire/VariantTable';
import { dealVariant, type VariantName } from '../components/apps/solitaire/variants';

// Recorded solutions to seeded shuffles, played through the same buttons as an ordinary game.
// Piles are zero-based columns. In FreeCell, 8–11 are cells and 12–15 are foundations.
// An empty tuple deals the next Spider row.
type Move = [] | [from: number, to: number, count?: number];
const rounds: { kind: VariantName; seed: number; moves: Move[] }[] = [
  {
    kind: 'freecell',
    seed: 0,
    moves: [
      [0, 13], [0, 12], [4, 6], [4, 8], [4, 9], [4, 14], [2, 14], [7, 5], [7, 10],
      [7, 12], [5, 4, 2], [8, 5], [5, 6, 2], [2, 5], [5, 2, 2], [5, 4], [5, 6], [3, 5],
      [5, 3, 2], [3, 5, 3], [3, 12], [4, 12], [0, 7], [4, 5, 3], [0, 8], [3, 0], [3, 15],
      [3, 13], [3, 4], [0, 4, 2], [0, 11], [0, 14], [1, 14], [5, 14], [1, 4], [10, 0],
      [1, 0], [1, 0], [1, 12], [5, 12], [1, 7], [1, 13], [9, 13], [2, 9], [2, 13],
      [6, 13], [5, 7, 4], [6, 0, 4], [2, 7], [2, 10], [2, 13], [2, 15], [4, 13], [10, 13],
      [6, 10], [6, 15], [6, 12], [8, 12], [9, 15], [0, 4, 2], [0, 12], [4, 0, 3], [4, 13],
      [6, 13], [6, 14], [7, 2, 4], [7, 12], [0, 4, 4], [0, 12], [0, 13], [11, 13], [7, 8],
      [7, 12], [10, 12], [4, 0, 6], [7, 9], [7, 10], [7, 15], [2, 15], [0, 15], [2, 14],
      [0, 14], [2, 15], [0, 15], [2, 14], [0, 14], [2, 15], [0, 15], [8, 14], [0, 14],
      [9, 14], [10, 15], [0, 15],
    ],
  },
  {
    kind: 'spider',
    seed: 1,
    moves: [
      [8, 6], [8, 7], [8, 7], [6, 8, 2], [], [9, 5, 2], [6, 9, 2], [9, 2, 3], [9, 7],
      [], [0, 1], [9, 0, 2], [], [], [7, 8], [], [7, 4, 2], [7, 3],
      [7, 0, 5], [2, 6], [7, 2], [1, 8], [7, 1], [8, 3, 4], [7, 8], [7, 5], [4, 3, 3],
      [2, 3, 2], [3, 8, 11], [5, 0, 2], [8, 5], [8, 6], [8, 1, 3], [8, 2], [5, 0, 2], [2, 5, 2],
      [0, 2, 10], [5, 3, 3], [5, 3], [5, 2, 2], [2, 3, 4], [3, 6, 9], [6, 3, 12], [5, 9], [5, 7],
      [5, 4], [5, 3], [5, 1], [5, 4], [2, 5], [5, 2], [2, 3, 2], [2, 5], [2, 5],
      [9, 1, 2], [9, 1], [9, 7], [9, 1], [0, 6], [6, 2, 2], [0, 6, 4], [2, 0, 3], [1, 0, 9],
      [7, 0, 2], [4, 2, 3], [0, 4, 3], [4, 3, 4], [0, 4], [0, 3], [3, 2, 9], [0, 6], [3, 2],
      [3, 6], [3, 6], [5, 3, 2], [6, 1, 8], [6, 1], [6, 5], [0, 6], [6, 2, 2], [6, 4],
      [4, 2, 3], [4, 0], [4, 6], [4, 7], [4, 0], [4, 8], [4, 0], [1, 0, 10], [1, 8],
      [1, 7, 2], [2, 1, 6], [6, 8], [1, 0, 7], [1, 7], [1, 2], [1, 7], [1, 3], [0, 1, 7],
      [1, 7, 8], [3, 1, 4], [3, 0], [8, 3, 3], [3, 1, 4], [1, 5, 9], [5, 3, 10], [3, 2, 11], [2, 0, 12],
    ],
  },
];

test.each(rounds)('$kind can finish a shuffled deal, undo and redo the win', ({ kind, seed, moves }) => {
  const initial = dealVariant(kind, seed);
  const sessions: { current: Sessions } = { current: { [kind]: { game: initial, past: [], future: [] } } };
  const { container } = render(<VariantTable kind={kind} sessions={sessions} changeVariant={jest.fn()} />);
  const status = screen.getByRole('status');
  const current = () => sessions.current[kind]!.game;

  function pile(index: number, count = 1) {
    if (index >= 12) return screen.getAllByLabelText(/^Foundation /)[index - 12];
    if (kind === 'freecell' && index >= 8) return screen.getAllByLabelText(/^Free cell /)[index - 8];
    const cards = container.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Column ' + (index + 1) + ',"], button[aria-label="Empty column ' + (index + 1) + '"]',
    );
    return cards[cards.length - count];
  }

  let before = initial;
  for (const [step, move] of moves.entries()) {
    before = current();
    expect(status).not.toHaveTextContent(/You won/);
    if (move.length === 0) {
      fireEvent.click(screen.getByText(/^Deal row/));
    } else {
      const [from, to, count] = move;
      fireEvent.click(pile(from, count));
      const destination = pile(to);
      expect(destination).toHaveAttribute('data-open', 'true');
      fireEvent.click(destination);
    }
    const game = current();
    expect(game.moves).toBe(step + 1);
    const remaining = game.columns.flat().length + game.stock.length + game.reserve.filter(Boolean).length;
    const completed = game.runs * 13 + game.foundations.reduce((sum, rank) => sum + rank, 0);
    expect(remaining + completed).toBe(kind === 'spider' ? 104 : 52);
  }

  const win = current();
  expect(win.columns.flat()).toHaveLength(0);
  expect(win.stock).toHaveLength(0);
  if (kind === 'spider') {
    expect(screen.getByText('Runs 8/8')).toBeVisible();
  } else {
    expect(win.foundations).toEqual([13, 13, 13, 13]);
    expect(win.reserve).toEqual([null, null, null, null]);
  }
  expect(status).toBeVisible();
  expect(status).toHaveTextContent(/You won!/);

  fireEvent.click(screen.getByText('Undo'));
  expect(current()).toEqual(before);
  expect(status).not.toHaveTextContent(/You won/);
  if (kind === 'spider') expect(screen.getByText('Runs 7/8')).toBeVisible();

  fireEvent.click(screen.getByText('Redo'));
  expect(current()).toEqual(win);
  expect(status).toHaveTextContent(/You won!/);

  fireEvent.click(screen.getByText('New deal'));
  expect(status).not.toHaveTextContent(/You won/);
  expect(screen.getByText('Moves: 0')).toBeVisible();
  expect(screen.getByText('Undo')).toBeDisabled();
  expect(screen.getByText('Redo')).toBeDisabled();
});
