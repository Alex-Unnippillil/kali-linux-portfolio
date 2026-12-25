import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import HelpOverlay from '../components/apps/HelpOverlay';

describe('HelpOverlay', () => {
  it('returns null when no instructions exist for the game', () => {
    const { container } = render(<HelpOverlay gameId="unknown" onClose={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders instructions when available', () => {
    render(<HelpOverlay gameId="2048" onClose={() => {}} />);
    expect(screen.getByText('2048 Help')).toBeInTheDocument();
    expect(
      screen.getByText('Reach the 2048 tile by merging numbers.')
    ).toBeInTheDocument();
    expect(screen.getByText(/up: ArrowUp/i)).toBeInTheDocument();
  });
});

it('keeps the first action focused and lets Esc cancel a key change before closing', () => {
  const close = jest.fn();
  render(<HelpOverlay gameId="2048" onClose={close} />);
  const start = screen.getByRole('button', { name: 'Close' });
  expect(start).toHaveFocus();
  const summary = screen.getByText('Customize keys');
  fireEvent.keyDown(start, { key: 'Tab', shiftKey: true });
  expect(summary).toHaveFocus();
  fireEvent.click(summary);
  const remap = screen.getByRole('button', { name: 'ArrowUp' });
  fireEvent.click(remap);
  fireEvent.keyDown(remap, { key: 'Escape' });
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(remap, { key: 'Escape' });
  expect(close).toHaveBeenCalledTimes(1);
});
