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
