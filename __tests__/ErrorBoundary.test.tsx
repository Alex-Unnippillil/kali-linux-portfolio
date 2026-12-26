import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ErrorBoundary from '../components/core/ErrorBoundary';


interface ProblemChildProps {
  shouldThrow?: boolean;
}

const ProblemChild = ({ shouldThrow }: ProblemChildProps) => {
  if (shouldThrow) {
    throw new Error('Boom');
  }

  return <p>All good</p>;
};

describe('ErrorBoundary', () => {
  const originalConsoleError = console.error;

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    console.error = originalConsoleError;
    jest.restoreAllMocks();
  });

  it('keeps a failed app isolated across shell rerenders until retried', () => {
    const { rerender } = render(<ErrorBoundary windowTitle="Editor"><ProblemChild shouldThrow /></ErrorBoundary>);
    rerender(<ErrorBoundary windowTitle="Editor"><ProblemChild /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('Editor');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('All good')).toBeInTheDocument();
  });

  it('renders fallback UI when an error is thrown', () => {
    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByText(/please refresh/i)).toBeInTheDocument();
  });

  it('recovers and renders children again when they change after an error', async () => {
    const { rerender } = render(
      <ErrorBoundary>
        <ProblemChild shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <ErrorBoundary>
        <ProblemChild />
      </ErrorBoundary>
    );

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    expect(screen.getByText('All good')).toBeInTheDocument();
  });

  it('isolates window failures and preserves sibling state until an explicit retry', () => {
    const desktop = (fail: boolean) => (
      <>
        <ErrorBoundary windowTitle="Example">
          <ProblemChild shouldThrow={fail} />
        </ErrorBoundary>
        <input aria-label="Draft" />
      </>
    );
    const { rerender } = render(desktop(false));
    fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'unsaved' } });
    rerender(desktop(true));
    rerender(desktop(false));
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load Example');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('All good')).toBeInTheDocument();
    expect(screen.getByLabelText('Draft')).toHaveValue('unsaved');
  });
});
