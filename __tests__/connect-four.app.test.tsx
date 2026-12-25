import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConnectFour from '../components/apps/connect-four';

const moveInColumn = (column: number) => {
  const columnButton = screen.getByRole('button', { name: new RegExp(`column ${column}`, 'i') });
  fireEvent.click(columnButton);
};

const openSettingsPanel = () => {
  fireEvent.click(screen.getByRole('button', { name: /settings/i }));
};

beforeAll(() => {
  class ResizeObserverMock {
    observe() { }
    unobserve() { }
    disconnect() { }
  }
  // @ts-ignore
  global.ResizeObserver = ResizeObserverMock;
});

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem('settings:quality', JSON.stringify(0));
  // @ts-ignore
  global.Worker = undefined;
});

describe('connect four app', () => {
  const playRedWin = () => [1, 1, 2, 2, 3, 3, 4].forEach(moveInColumn);
  const redWins = () => JSON.parse(localStorage.getItem('connect_four:stats')!).local.redWins;

  it.each(['current', 'legacy'])('restores a %s completed round once and reverses its score on undo', (version) => {
    localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    localStorage.setItem('connect_four:match_mode', JSON.stringify('best_of_3'));
    const game = render(<ConnectFour />);
    playRedWin();
    expect(redWins()).toBe(1);
    game.unmount();
    if (version === 'legacy') {
      const key = 'connect_four:active_game_v1';
      const saved = JSON.parse(localStorage.getItem(key)!);
      delete saved.beforeResult;
      localStorage.setItem(key, JSON.stringify(saved));
    }
    render(<ConnectFour />);
    expect(screen.getByText(/Match: 1-0/)).toBeInTheDocument();
    expect(redWins()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(redWins()).toBe(0);
    expect(screen.getByText(/Match: 0-0/)).toBeInTheDocument();
    moveInColumn(4);
    expect(redWins()).toBe(1);
  });

  it('recovers from an incomplete score record without losing a valid board', () => {
    localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    const game = render(<ConnectFour />);
    moveInColumn(6);
    game.unmount();
    localStorage.setItem('connect_four:stats', JSON.stringify({ cpu: {}, local: {} }));
    render(<ConnectFour />);
    expect(screen.getByTestId('connect-four-cell-5-5')).toHaveAttribute('data-token', 'red');
    expect(redWins()).toBe(0);
  });

  it('starts a playable new series when Play again follows a completed match', () => {
    localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    localStorage.setItem('connect_four:match_mode', JSON.stringify('best_of_3'));
    render(<ConnectFour />);
    playRedWin();
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    playRedWin();
    expect(screen.getByText(/Match winner:/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    moveInColumn(5);
    expect(screen.getByTestId('connect-four-cell-5-4')).toHaveAttribute('data-token', 'red');
    expect(screen.getByText(/Match: 0-0/)).toBeInTheDocument();
    expect(redWins()).toBe(2);
  });

  it('keeps the board playable when storage reads are blocked', () => {
    const read = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Unavailable', 'SecurityError');
    });
    try {
      render(<ConnectFour />);
      expect(screen.getByRole('grid')).toBeInTheDocument();
    } finally {
      read.mockRestore();
    }
  });

  it('unlocks an unfinished saved board left behind by the old rematch button', () => {
    localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    localStorage.setItem('connect_four:match_mode', JSON.stringify('best_of_3'));
    const game = render(<ConnectFour />);
    game.unmount();
    localStorage.setItem('connect_four:match_state', JSON.stringify({
      red: 2, yellow: 0, draws: 0, games: 2, matchWinner: 'red',
    }));
    render(<ConnectFour />);
    moveInColumn(4);
    expect(screen.getByTestId('connect-four-cell-5-3')).toHaveAttribute('data-token', 'red');
    expect(screen.getByText(/Match: 0-0/)).toBeInTheDocument();
  });

  it('drops a disc in the correct cell', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    expect(screen.getAllByRole('row')).toHaveLength(6);
    expect(screen.getAllByRole('gridcell')).toHaveLength(42);
    const columnButton = screen.getByRole('button', { name: /column 1/i });
    fireEvent.click(columnButton);

    const cell = screen.getByTestId('connect-four-cell-5-0');
    expect(cell).toHaveAttribute('data-token', 'red');
  });

  it('detects a win and updates the status', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    const col1 = screen.getByRole('button', { name: /column 1/i });
    const col2 = screen.getByRole('button', { name: /column 2/i });
    const col3 = screen.getByRole('button', { name: /column 3/i });
    const col4 = screen.getByRole('button', { name: /column 4/i });

    fireEvent.click(col1); // red
    fireEvent.click(col1); // yellow
    fireEvent.click(col2); // red
    fireEvent.click(col2); // yellow
    fireEvent.click(col3); // red
    fireEvent.click(col3); // yellow
    fireEvent.click(col4); // red wins

    expect(screen.getAllByText(/wins\./i).length).toBeGreaterThan(0);
  });

  it('undo restores the previous state', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    const col1 = screen.getByRole('button', { name: /column 1/i });
    const col2 = screen.getByRole('button', { name: /column 2/i });

    fireEvent.click(col1);
    fireEvent.click(col2);

    fireEvent.click(screen.getByRole('button', { name: /undo/i }));

    const cell = screen.getByTestId('connect-four-cell-5-1');
    expect(cell).toHaveAttribute('data-token', '');
  });

  it('CPU move arrives after the player move', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('cpu'));
    window.localStorage.setItem('connect_four:human_token', JSON.stringify('red'));
    window.localStorage.setItem('connect_four:human_starts', JSON.stringify(true));
    window.localStorage.setItem('settings:difficulty', JSON.stringify('easy'));

    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/You:/i)).toBeInTheDocument();
    });

    const columnButton = screen.getByRole('button', { name: /column 1/i });
    fireEvent.click(columnButton);

    const before = document.querySelectorAll('[data-token="yellow"]');
    expect(before.length).toBe(0);

    await waitFor(() => {
      const after = document.querySelectorAll('[data-token="yellow"]');
      expect(after.length).toBeGreaterThan(0);
    }, { timeout: 5000 });
  });

  it('persists and restores game state', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    const firstRender = render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    moveInColumn(1); // red
    moveInColumn(2); // yellow

    expect(screen.getByTestId('connect-four-cell-5-0')).toHaveAttribute('data-token', 'red');
    expect(screen.getByTestId('connect-four-cell-5-1')).toHaveAttribute('data-token', 'yellow');

    firstRender.unmount();

    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByTestId('connect-four-cell-5-0')).toHaveAttribute('data-token', 'red');
    });
    expect(screen.getByTestId('connect-four-cell-5-1')).toHaveAttribute('data-token', 'yellow');
  });

  it('discard saved game clears resume state', async () => {
    window.localStorage.setItem('connect_four:mode', JSON.stringify('local'));
    const firstRender = render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    moveInColumn(1);
    moveInColumn(2);

    openSettingsPanel();
    fireEvent.click(screen.getByRole('button', { name: /discard saved game/i }));
    firstRender.unmount();

    render(<ConnectFour />);

    await waitFor(() => {
      expect(screen.getByText(/local match/i)).toBeInTheDocument();
    });

    expect(screen.getByTestId('connect-four-cell-5-0')).toHaveAttribute('data-token', '');
    expect(screen.getByTestId('connect-four-cell-5-1')).toHaveAttribute('data-token', '');
  });
});
