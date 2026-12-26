import { act, render, screen, fireEvent } from '@testing-library/react';
import { getWordOfTheDay, buildResultMosaic } from '../utils/wordle';
import type { ComponentType } from 'react';

let Wordle: ComponentType<{ windowMeta?: { isFocused?: boolean } }>;


describe('Wordle', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2024-01-01T00:00:00Z'));
    Object.assign(navigator, {
      clipboard: { writeText: jest.fn() },
    });
    localStorage.clear();
    Wordle = require('../components/apps/wordle').default;
  });
  afterEach(() => {
    jest.clearAllTimers();
  });

  test('typing is isolated to the active window and ignores shortcuts', () => {
    const { rerender } = render(<Wordle windowMeta={{ isFocused: false }} />);
    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByPlaceholderText('Guess')).toHaveValue('');
    rerender(<Wordle windowMeta={{ isFocused: true }} />);
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByPlaceholderText('Guess')).toHaveValue('D');
  });

  test('common accepts ordinary guesses outside the old A-only sample', () => {
    render(<Wordle />);
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: 'APPLE' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.queryByText('Word not in dictionary.')).toBeNull();
    expect(JSON.parse(localStorage.getItem('wordle-guesses-common-2024-01-01')!)[0].guess).toBe('APPLE');
  });

  test('new daily puzzles span the alphabet and always accept the chosen word', () => {
    const { dictionaries } = require('../utils/wordle');
    const answers = Array.from({ length: 90 }, (_, day) =>
      getWordOfTheDay('common', new Date(Date.UTC(2027, 0, day + 1)))
    );
    expect(new Set(answers.map(word => word[0])).size).toBeGreaterThan(12);
    for (const answer of answers) {
      expect(answer).toMatch(/^[A-Z]{5}$/);
      expect(dictionaries.common).toContain(answer);
    }
  });

  test('solves puzzle and shares result', async () => {
    render(<Wordle />);
    const solution = getWordOfTheDay(
      'common',
      new Date('2024-01-01T00:00:00Z')
    );
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: solution } });
    fireEvent.submit(input.closest('form')!);
    const shareBtn = await screen.findByText('Share');
    fireEvent.click(shareBtn);
    expect((navigator as any).clipboard.writeText).toHaveBeenCalled();
  });

  test('displays results when sharing is unavailable and lets players reset them', () => {
    Object.assign(navigator, { clipboard: undefined, share: undefined });
    render(<Wordle />);
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: getWordOfTheDay() } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText('Solved in 1 of 6!')).toBeVisible();
    fireEvent.click(screen.getByText('Share'));
    expect(screen.getByText('Copy failed. Select the results below.')).toBeVisible();
    fireEvent.click(screen.getByText('Reset today’s result'));
    expect(screen.getByPlaceholderText('Guess')).toHaveValue('');
    expect(screen.getByText('Guess 1 of 6')).toBeVisible();
  });

  test('a UTC rollover preserves yesterday’s guesses and begins a fresh board', () => {
    jest.setSystemTime(new Date('2024-01-01T23:59:59Z'));
    render(<Wordle />);
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: 'APPLE' } });
    fireEvent.submit(input.closest('form')!);
    act(() => { jest.advanceTimersByTime(1050); });
    expect(screen.getByText('Guess 1 of 6')).toBeVisible();
    expect(localStorage.getItem('wordle-guesses-common-2024-01-01')).toContain('APPLE');
    expect(localStorage.getItem('wordle-guesses-common-2024-01-02')).toBe('[]');
  });

  test('supports themed word packs', async () => {
    render(<Wordle />);
    const packSelect = screen.getByLabelText('Word Pack');
    fireEvent.change(packSelect, { target: { value: 'animals' } });
    const solution = getWordOfTheDay(
      'animals',
      new Date('2024-01-01T00:00:00Z')
    );
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: solution } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText('Share')).toBeInTheDocument();
  });

  test('enforces hard mode rules', async () => {
    render(<Wordle />);
    const hardToggle = screen.getByLabelText('Hard Mode');
    fireEvent.click(hardToggle);

    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: 'ABDOM' } });
    fireEvent.submit(input.closest('form')!);

    fireEvent.change(input, { target: { value: 'ACORN' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByText(/Hard mode: (guess must contain [A-Z]|[A-Z] (must|cannot) be in position [1-5])/i)).toBeInTheDocument();
    expect(screen.getByText('Guess 2 of 6')).toBeVisible();
  });

  test('word of the day is based on date seed', () => {
    const d1 = new Date('2024-01-01T00:00:00Z');
    const d2 = new Date('2024-01-02T00:00:00Z');
    const w1 = getWordOfTheDay('common', d1);
    const w2 = getWordOfTheDay('common', d1);
    const w3 = getWordOfTheDay('common', d2);
    expect(w1).toBe(w2);
    expect(w1).not.toBe(w3);
  });

  test('stores attempt history locally', async () => {
    render(<Wordle />);
    const solution = getWordOfTheDay(
      'common',
      new Date('2024-01-01T00:00:00Z')
    );
    const input = screen.getByPlaceholderText('Guess');
    fireEvent.change(input, { target: { value: solution } });
    fireEvent.submit(input.closest('form')!);
    await screen.findByText('Share');
    const historyRaw = localStorage.getItem('wordle-history-common');
    const history = JSON.parse(historyRaw as string);
    expect(history['2024-01-01'].solution).toBe(solution);
    expect(history['2024-01-01'].success).toBe(true);
  });

  test('builds shareable result text mosaic', () => {
    const mosaic = buildResultMosaic([
      ['correct', 'present', 'absent'] as (
        | 'correct'
        | 'present'
        | 'absent'
      )[],
      ['absent', 'correct', 'present'] as (
        | 'correct'
        | 'present'
        | 'absent'
      )[],
    ]);
    expect(mosaic).toBe('🟩🟨⬛\n⬛🟩🟨');
  });

  test('solver panel autofills input from suggestions', () => {
    render(<Wordle />);

    fireEvent.click(screen.getByLabelText('Solver'));
    expect(screen.getByText(/Remaining solutions:/)).toBeInTheDocument();

    const suggestionButtons = screen.getAllByRole('button', {
      name: /Use suggestion /,
    });
    const firstSuggestionLabel = suggestionButtons[0].textContent || '';
    const suggestedWord = firstSuggestionLabel.split(' ')[0];

    fireEvent.click(suggestionButtons[0]);

    expect(screen.getByPlaceholderText('Guess')).toHaveValue(suggestedWord);
  });
});
