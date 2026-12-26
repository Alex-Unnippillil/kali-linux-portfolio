import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import GameLayout, { useInputRecorder } from '../components/apps/GameLayout';
import useInputMapping, { getMapping } from '../components/apps/Games/common/input-remap/useInputMapping';
import useGameControls from '../components/apps/useGameControls';
import { shouldHandleGameKey } from '../utils/gameInput';

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a new player gets an inline cue without a tutorial flag or modal', () => {
  const { container } = render(<GameLayout gameId="asteroids"><button>Play</button></GameLayout>);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Play' }).closest('[inert]')).toBeNull();
  expect(container.querySelector('[data-game-cue]')).toHaveTextContent('Space Fire');
  expect(localStorage.getItem('seen_tutorial_asteroids')).toBeNull();
});

test('the game suspends while reading Help, changing settings or switching windows', () => {
  const onPauseChange = jest.fn();
  const game = (focused: boolean) =>
    <GameLayout gameId="snake" onPauseChange={onPauseChange} settingsPanel="Preferences" isFocused={focused} pauseHotkeys={['p']}>
      <button type="button">Board</button>
    </GameLayout>;
  const { rerender } = render(game(true));
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  expect(onPauseChange).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onPauseChange).toHaveBeenLastCalledWith(false);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(onPauseChange).toHaveBeenLastCalledWith(true);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(onPauseChange).toHaveBeenLastCalledWith(false);
  rerender(game(false));
  expect(onPauseChange).toHaveBeenLastCalledWith(true);
  fireEvent.keyDown(window, { key: 'p' });
  rerender(game(true));
  expect(onPauseChange).toHaveBeenLastCalledWith(false);
  fireEvent.keyDown(window, { key: 'p' });
  expect(screen.getAllByRole('button', { name: 'Resume' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  expect(onPauseChange).toHaveBeenLastCalledWith(false);
  expect(screen.queryByText('Replay')).not.toBeInTheDocument();
});

test('recorder replays inputs at their recorded times and cancels pending work on unmount', () => {
  jest.useFakeTimers();
  const replayed = jest.fn();
  const { result, unmount } = renderHook(() => useInputRecorder());
  result.current.registerReplay(replayed);
  act(() => {
    result.current.record('left');
    jest.advanceTimersByTime(320);
    result.current.record('right');
    result.current.replay();
    jest.advanceTimersByTime(319);
  });
  expect(replayed).toHaveBeenCalledTimes(1);
  expect(replayed).toHaveBeenCalledWith('left', 0);
  act(() => jest.advanceTimersByTime(1));
  expect(replayed).toHaveBeenCalledWith('right', 1);
  act(() => result.current.replay());
  unmount();
  jest.runOnlyPendingTimers();
  expect(replayed).toHaveBeenCalledTimes(3);
});

test('changing a key in Help updates the active game and only reads storage once for inline defaults', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
  const getDirectory = jest.fn().mockRejectedValue(new Error('No OPFS'));
  Object.defineProperty(navigator, 'storage', { value: { getDirectory }, configurable: true });
  try {
    const useControls = () => useInputMapping('test-game', { up: 'w', down: 's' });
    const game = renderHook(useControls);
    const help = renderHook(useControls);
    await act(async () => {});
    for (let i = 0; i < 5; i += 1) game.rerender();
    expect(getDirectory).toHaveBeenCalledTimes(1);
    await act(async () => { help.result.current[1]('up', 's'); });
    expect(game.result.current[0]).toEqual({ up: 's', down: 'w' });
    expect(getMapping('test-game')).toEqual({ up: 's', down: 'w' });
    await waitFor(() => expect(localStorage.getItem('game-controls:test-game')).toContain('up'));
  } finally {
    if (original) Object.defineProperty(navigator, 'storage', original);
    else Reflect.deleteProperty(navigator, 'storage');
  }
});

test('fast turns survive unrelated keys, native input and modifiers are ignored', () => {
  const direction = jest.fn();
  const { rerender } = renderHook((isFocused) => useGameControls(direction, 'snake', { isFocused }), { initialProps: true });
  fireEvent.keyDown(window, { key: 'b' });
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  fireEvent.keyDown(window, { key: 'ArrowLeft', repeat: true });
  fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
  rerender(false);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(direction.mock.calls).toEqual([[{ x: 0, y: -1 }], [{ x: -1, y: 0 }]]);
  expect(shouldHandleGameKey({ target: document.createElement('select') })).toBe(false);
});

test('read-only snapshot replays bound idle time, retain the final move and do not store RNG', () => {
  jest.useFakeTimers();
  const replayed = jest.fn();
  const { result } = renderHook(() => useInputRecorder({ restoreRng: false, snapshotPlayback: true }));
  result.current.registerReplay(replayed);
  act(() => {
    result.current.record('first');
    result.current.record('second');
    jest.advanceTimersByTime(9000);
    result.current.record('last');
    result.current.replay();
    jest.advanceTimersByTime(249);
  });
  expect(result.current.log.current[0].rng).toBeUndefined();
  expect(replayed).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(1));
  expect(replayed).toHaveBeenLastCalledWith('second', 1);
  act(() => jest.advanceTimersByTime(1000));
  expect(replayed).toHaveBeenLastCalledWith('last', 2);
  expect(result.current.replaying).toBe(true);
  act(() => jest.advanceTimersByTime(1000));
  expect(result.current.replaying).toBe(false);
});

test('More pauses play until a dismissal, an action, or loss of focus', () => {
  const onPauseChange = jest.fn();
  const layout = (isFocused: boolean) =>
    <GameLayout gameId="snake" highScore={12} isFocused={isFocused} onPauseChange={onPauseChange}>
      Board
    </GameLayout>;
  const { rerender } = render(layout(true));
  const more = screen.getByRole('button', { name: 'More' });
  const sharing = () => screen.queryByRole('button', { name: 'Share Score' });
  expect(sharing()).toBeNull();
  fireEvent.click(more);
  expect(sharing()).toBeVisible();
  expect(onPauseChange).toHaveBeenLastCalledWith(true);
  fireEvent.keyDown(sharing()!, { key: 'Escape' });
  expect(sharing()).toBeNull();
  expect(more).toHaveFocus();
  expect(onPauseChange).toHaveBeenLastCalledWith(false);
  fireEvent.click(more);
  fireEvent.pointerDown(document.body);
  expect(sharing()).toBeNull();
  fireEvent.click(more);
  rerender(layout(false));
  expect(sharing()).toBeNull();
  expect(onPauseChange).toHaveBeenLastCalledWith(true);
});
