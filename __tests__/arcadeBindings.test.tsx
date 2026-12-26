import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import Game2048 from '../components/apps/2048';
import HelpOverlay from '../components/apps/HelpOverlay';
import useGameControls from '../components/apps/useGameControls';
import useInputMapping from '../components/apps/Games/common/input-remap/useInputMapping';

afterEach(() => { localStorage.clear(); });

test('2048 loads saved directions without opening Help and omits conflicting shortcuts', async () => {
  localStorage.setItem('game-controls:2048', JSON.stringify({ left: 'r', down: 'u' }));
  const { container } = render(<Game2048 />);
  const cue = container.querySelector('[data-game-cue]');
  await waitFor(() => expect(cue).toHaveTextContent('R ↑ U →'));
  expect(cue).not.toHaveTextContent(/R to reset|U to undo/);
});

test('a held control releases even after moving focus to an editor or holding a modifier', () => {
  render(<input aria-label="Name" />);
  const { result } = renderHook(() => useGameControls(null, 'asteroids'));
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(result.current.keys.ArrowLeft).toBe(true);
  const field = screen.getByRole('textbox');
  fireEvent.keyUp(field, { key: 'ArrowLeft', ctrlKey: true });
  expect(result.current.keys.ArrowLeft).toBeFalsy();
  fireEvent.keyDown(field, { key: ' ' });
  expect(result.current.fire).toBe(false);
});

test('the asteroid warp shortcut does not swallow a custom paddle binding', async () => {
  localStorage.setItem('game-controls:breakout', JSON.stringify({ left: 'h' }));
  const { result } = renderHook(() => {
    useInputMapping('breakout', { left: 'ArrowLeft' });
    return useGameControls(null, 'breakout');
  });
  await act(async () => {});
  fireEvent.keyDown(window, { key: 'h' });
  expect(result.current.keys.h).toBe(true);
  expect(result.current.hyperspace).toBe(false);
});

test('the key editor rejects unavailable shortcuts and updates help text on a swap', async () => {
  render(<HelpOverlay gameId="lane-runner" onClose={jest.fn()} />);
  fireEvent.click(screen.getByText('Customize keys'));
  const left = screen.getByRole('button', { name: 'ArrowLeft' });
  fireEvent.click(left);
  fireEvent.keyDown(left, { key: 'x', ctrlKey: true });
  expect(left).toHaveTextContent('Press key...');
  fireEvent.keyDown(left, { key: '?' });
  expect(left).toHaveTextContent('Press key...');
  fireEvent.keyDown(left, { key: 'r' });
  expect(left).toHaveTextContent('R');
  expect(screen.getByText(/swipe or press R and →/i)).toHaveTextContent('← to restart');
  await act(async () => {});
});
