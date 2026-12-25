import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import InputLab from '../apps/input-lab';

describe('Input Lab status region', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  });

  it('announces validation errors politely', () => {
    render(<InputLab />);

    act(() => {
      jest.runAllTimers();
    });

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveTextContent('Error: Text is required');
  });

  it('announces saved state politely', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<InputLab />);

    const input = screen.getByLabelText('Text');
    await user.type(input, 'Hello world');

    act(() => {
      jest.runOnlyPendingTimers();
    });

    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveTextContent('Saved');
  });

  it('does not restore stale text or lose the final edit when closed during debounce', async () => {
    localStorage.setItem('input-lab:text', 'Older');
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { unmount } = render(<InputLab />);
    const input = screen.getByLabelText('Text');
    expect(input).toHaveValue('Older');
    await user.type(input, ' draft');
    expect(screen.getByRole('status')).not.toHaveTextContent('Saved');
    unmount();
    expect(localStorage.getItem('input-lab:text')).toBe('Older draft');
    render(<InputLab />);
    expect(screen.getByLabelText('Text')).toHaveValue('Older draft');
    await user.click(screen.getByRole('button', { name: 'Clear saved text' }));
    act(() => { jest.runOnlyPendingTimers(); });
    expect(screen.getByLabelText('Text')).toHaveValue('');
    expect(localStorage.getItem('input-lab:text')).toBeNull();
  });


  it('supports pausing logging and filtering events', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    render(<InputLab />);

    const input = screen.getByLabelText('Text');
    await user.type(input, 'A');

    expect(screen.getByText(/Total events:/)).toHaveTextContent('Total events:');
    expect(screen.getByText(/Total events:/)).not.toHaveTextContent('Total events: 0');

    const pauseButton = screen.getByRole('button', { name: 'Pause logging' });
    await user.click(pauseButton);
    await user.type(input, 'BC');

    expect(screen.getByRole('button', { name: 'Resume logging' })).toHaveAttribute('aria-pressed', 'true');

    const totalEventsText = screen.getByText(/Total events:/).textContent || '';
    const totalEvents = Number(totalEventsText.replace(/[^0-9]/g, ''));

    await user.click(screen.getByRole('button', { name: 'Resume logging' }));
    await user.type(input, 'D');

    const updatedTotalText = screen.getByText(/Total events:/).textContent || '';
    const updatedTotal = Number(updatedTotalText.replace(/[^0-9]/g, ''));
    expect(updatedTotal).toBeGreaterThan(totalEvents);

    const filter = screen.getByLabelText('Filter events');
    await user.selectOptions(filter, 'keydown');

    expect(screen.getByText(/"type": "keydown"/)).toBeInTheDocument();
  });

});
