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
