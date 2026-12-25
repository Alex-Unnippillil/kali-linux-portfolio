import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import PlatformerApp from '../components/apps/platformer';
import { step } from '../games/platformer/logic';

jest.mock('../games/platformer/logic', () => {
  const actual = jest.requireActual('../games/platformer/logic');
  return { ...actual, step: jest.fn(actual.step) };
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test.each([60, 120, 144, 240])('platformer movement and paused time at %i Hz', (hz) => {
  const original = window.matchMedia;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  const frames = new Map();
  let id = 0;
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(++id, callback);
    return id;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((frame) => frames.delete(frame));
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function context() {
    return new Proxy({ canvas: this }, { get: (target, key) => target[key] ?? (() => {}) });
  });

  const advance = (now) => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((frame) => frame(now));
  };
  try {
    const { unmount, rerender } = render(<PlatformerApp />);
    fireEvent.keyDown(window, { code: 'ArrowRight', key: 'ArrowRight' });
    act(() => {
      for (let i = 0; i <= hz; ++i) advance(1000 + i * 1000 / hz);
    });
    expect(step).toHaveBeenCalledTimes(60);
    const state = step.mock.results[59].value;
    expect(state.player.x).toBeGreaterThan(state.level.spawn.x + 100);
    expect(state.time).toBeCloseTo(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(frames.size).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    act(() => { advance(20000); advance(20017); });
    expect(step).toHaveBeenCalledTimes(61);
    expect(step.mock.calls[60][1].right).toBe(false);
    rerender(<PlatformerApp windowMeta={{ isFocused: false }} />);
    expect(frames.size).toBe(0);
    unmount();
    expect(frames.size).toBe(0);
  } finally {
    window.matchMedia = original;
  }
});
