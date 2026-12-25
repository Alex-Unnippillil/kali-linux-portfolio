import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Sokoban from '../apps/sokoban';

describe('Sokoban board', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('a tap on the adjacent crate completes the tutorial and replay restores it', () => {
    render(<Sokoban />);
    const tile = screen.getByRole('group', { name: 'Warehouse floor' })
      .querySelectorAll('[data-tile]')[7];
    fireEvent.click(tile);
    expect(screen.getByText('Level Complete!')).toBeVisible();
    expect(screen.getByLabelText('Crate on goal')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(screen.getByLabelText('Crate')).toBeVisible();
    expect(screen.getByText('Moves: 0')).toBeVisible();
  });

  test('storage restrictions do not prevent a win or the next level', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<Sokoban />);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('Level Complete!')).toBeVisible();
    fireEvent.click(screen.getByText('Next level'));
    expect(screen.getByLabelText('Level')).toHaveValue('1');
  });
});
