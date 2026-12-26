import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Solitaire from '../components/apps/solitaire';

beforeEach(() => localStorage.clear());

test.each([false, true])('draw and undo update history exactly once with Strict Mode %s', (strict) => {
  render(strict ? <React.StrictMode><Solitaire /></React.StrictMode> : <Solitaire />);
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  click('24 cards in stock');
  expect(screen.getByText('Moves: 1')).toBeInTheDocument();
  click('Undo');
  expect(screen.getByRole('button', { name: '24 cards in stock' })).toBeVisible();
  click('Redo');
  expect(screen.getByRole('button', { name: '23 cards in stock' })).toBeVisible();
  click('Undo');
  click('24 cards in stock');
  expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
  expect(screen.getByText('Moves: 1')).toBeInTheDocument();
});

test('touch preview remains visible and is removed on cancellation and close', () => {
  const { unmount } = render(<Solitaire />);
  const card = screen.getByRole('button', { name: /^Tableau 1 card/ });
  card.setPointerCapture = jest.fn();
  const pointer = (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    pointerId: 3, pointerType: 'touch', clientX: 4, clientY: 5,
  });
  fireEvent(card, pointer('pointerdown'));
  const ghost = document.body.lastElementChild as HTMLElement;
  expect(ghost.style.opacity).toBe('1');
  expect(ghost.style.position).toBe('fixed');
  expect(card.style.opacity).toBe('0');
  fireEvent(window, pointer('pointercancel'));
  expect(ghost).not.toBeInTheDocument();
  expect(card.style.opacity).toBe('');
  expect(screen.getByText('Moves: 0')).toBeVisible();
  fireEvent(card, pointer('pointerdown'));
  const nextGhost = document.body.lastElementChild;
  unmount();
  expect(nextGhost).not.toBeInTheDocument();
});

test('switching variants preserves Klondike and keeps optional game histories separate', () => {
  render(<Solitaire />);
  const choose = (name: string) => fireEvent.change(screen.getByRole('combobox'), { target: { value: name } });
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  click('24 cards in stock');
  const bank = localStorage.getItem('solitaireBankroll');
  choose('spider');
  click('Deal row (5)');
  expect(screen.getByText('Moves: 1')).toBeVisible();
  choose('freecell');
  expect(screen.getByText('Moves: 0')).toBeVisible();
  const cards = screen.getAllByRole('button', { name: /^Column 1,/ });
  fireEvent.click(cards[cards.length - 1]);
  click('Free cell 1, empty');
  expect(screen.getByText('Moves: 1')).toBeVisible();
  click('Undo');
  expect(screen.getByRole('button', { name: 'Free cell 1, empty' })).toBeEnabled();
  click('Redo');
  expect(screen.getByText('Moves: 1')).toBeVisible();
  choose('klondike');
  expect(screen.getByRole('button', { name: '23 cards in stock' })).toBeVisible();
  expect(localStorage.getItem('solitaireBankroll')).toBe(bank);
  choose('spider');
  expect(screen.getByRole('button', { name: 'Deal row (4)' })).toBeVisible();
});

test('keyboard foundation moves identify the source and destination and reject illegal cards', () => {
  // A fixed shuffle deals the ace of spades first and a non-ace to pile two.
  const initial = jest.spyOn(Math, 'random').mockReturnValue(0);
  try {
    render(<Solitaire />);
    const play = (pile: number) => fireEvent.keyDown(
      screen.getByRole('button', { name: new RegExp('^Tableau ' + pile + ' card') }), { key: 'Enter' },
    );
    play(2);
    expect(screen.getByText('Cannot move tableau 2 to a foundation.')).toBeInTheDocument();
    expect(screen.getByText('Moves: 0')).toBeVisible();
    play(1);
    expect(screen.getByText('Moved tableau 1 to foundation 1.')).toBeInTheDocument();
    expect(screen.getByText('Moves: 1')).toBeVisible();
  } finally {
    initial.mockRestore();
  }
});
