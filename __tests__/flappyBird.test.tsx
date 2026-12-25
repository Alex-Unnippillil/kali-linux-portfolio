import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import FlappyBird from '../components/apps/flappy-bird';

beforeAll(() => {
  // Minimal ResizeObserver mock for the test environment
  // @ts-ignore
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe('FlappyBird', () => {
  it('starts the game with default skins', async () => {
    render(<FlappyBird />);
    fireEvent.click(screen.getByText('Start'));
    expect(await screen.findByText('Get Ready')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(await screen.findByText('Score: 0')).toBeInTheDocument();
  });

  it('starts the game with alternate skins', async () => {
    render(<FlappyBird />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.change(screen.getByLabelText('Bird Skin'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Pipe Skin'), { target: { value: '1' } });
    fireEvent.click(screen.getByText('Close settings'));
    fireEvent.click(screen.getByText('Start'));
    expect(await screen.findByText('Get Ready')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(await screen.findByText('Score: 0')).toBeInTheDocument();
  });

  it('keeps the field clear and shows every option from Settings', () => {
    render(<FlappyBird />);
    expect(screen.queryByLabelText('Difficulty')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByLabelText('Difficulty')).toBeInTheDocument();
    expect(screen.getByLabelText('Practice mode')).toBeInTheDocument();
    expect(screen.getByLabelText('Ghost run')).toBeInTheDocument();
    expect(screen.getByLabelText('Sound effects')).toBeInTheDocument();
  });

  it('persists sound effects toggle in localStorage', () => {
    render(<FlappyBird />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const sfxToggle = screen.getByLabelText('Sound effects');
    fireEvent.click(sfxToggle);
    expect(window.localStorage.getItem('flappy-sfx-enabled')).toBe('0');
    fireEvent.click(sfxToggle);
    expect(window.localStorage.getItem('flappy-sfx-enabled')).toBe('1');
  });

  it('toggles the settings panel from the toolbar', async () => {
    render(<FlappyBird />);
    fireEvent.click(screen.getByText('Start'));
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    const settingsButton = await screen.findByRole('button', { name: 'Settings' });
    fireEvent.click(settingsButton);
    expect(await screen.findByText('Controls')).toBeInTheDocument();
  });

  it('pauses via the toolbar hotkey', async () => {
    render(<FlappyBird />);
    fireEvent.click(screen.getByText('Start'));
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    fireEvent.keyDown(window, { key: 'Escape' });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Resume')).toBeInTheDocument();
  });
});
