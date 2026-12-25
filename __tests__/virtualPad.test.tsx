import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import VirtualPad from '../components/apps/Games/common/VirtualPad';

test('direction-only games show four named controls without empty actions', () => {
  const direction = jest.fn();
  render(<VirtualPad onDirection={direction} />);
  expect(screen.getAllByRole('button')).toHaveLength(4);
  const up = screen.getByRole('button', { name: 'Move up' });
  fireEvent.keyDown(up, { key: 'Enter' });
  fireEvent.keyUp(up, { key: 'Enter' });
  expect(direction).toHaveBeenCalledTimes(1);
  expect(direction).toHaveBeenCalledWith({ x: 0, y: -1 });
});

test('horizontal controls release steering and fire independently', () => {
  const direction = jest.fn();
  const button = jest.fn();
  const release = jest.fn();
  render(<VirtualPad horizontalOnly buttons={{ A: 'Fire' }} onButton={button} onDirection={direction} onRelease={release} />);
  expect(screen.getAllByRole('button')).toHaveLength(3);
  const action = screen.getByRole('button', { name: 'Fire' });
  const left = screen.getByRole('button', { name: 'Move left' });
  fireEvent.keyDown(left, { key: ' ' });
  fireEvent.keyDown(action, { key: 'Enter' });
  expect(button).toHaveBeenCalledWith('A');
  expect(direction).toHaveBeenCalledWith({ x: -1, y: 0 });
  fireEvent.keyUp(action, { key: 'Enter' });
  expect(release.mock.calls).toEqual([['A']]);
  fireEvent.pointerCancel(left);
  expect(release.mock.calls).toEqual([['A'], ['left']]);
});
