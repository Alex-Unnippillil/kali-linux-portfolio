import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import Blackjack from '../components/apps/blackjack';
import { Shoe } from '../components/apps/blackjack/engine';
import PracticeCount from '../components/apps/blackjack/PracticeCount';

const card = (value: string) => ({ suit: '\u2660', value });

describe('Blackjack UI', () => {
  test('history explains when the first result will appear', () => {
    render(<Blackjack windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByText('Show History'));
    expect(screen.getByText(/Finish a hand/)).toBeVisible();
    fireEvent.click(screen.getByText('Hide History'));
    expect(screen.queryByText(/Finish a hand/)).toBeNull();
  });

  test('practice allows one whole-number guess per card and cancels pending draws on reset', () => {
    jest.useFakeTimers();
    const draw = jest.spyOn(Shoe.prototype, 'draw');
    try {
      render(<React.StrictMode><PracticeCount /></React.StrictMode>);
      const input = screen.getByLabelText('Enter running count guess');
      const submit = screen.getByText('Submit');
      fireEvent.change(input, { target: { value: '0.5' } });
      expect(submit).toBeDisabled();
      fireEvent.change(input, { target: { value: '0' } });
      fireEvent.click(submit);
      expect(input).toHaveAttribute('readonly');
      fireEvent.change(input, { target: { value: '1' } });
      expect(submit).toBeDisabled();
      fireEvent.click(screen.getByText('New Shoe'));
      expect(input).toHaveValue(null);
      draw.mockClear();
      act(() => { jest.advanceTimersByTime(1500); });
      expect(draw).not.toHaveBeenCalled();
    } finally {
      draw.mockRestore();
      jest.useRealTimers();
    }
  });

  test('keyboard shortcuts do not fire while typing in inputs', () => {
    render(<Blackjack windowMeta={{ isFocused: true }} />);
    const penetrationInput = screen.getByLabelText('Penetration');
    penetrationInput.focus();
    fireEvent.keyDown(penetrationInput, { key: '1' });
    expect(screen.getByText(/Bet: 0/)).toBeInTheDocument();
  });

  test('each action executes once, updates visible cards and permits repeat betting', () => {
    const deck = ['2','3','8','10','5','K'].map(card);
    render(<React.StrictMode><Blackjack testDeck={deck} windowMeta={{ isFocused: true }} /></React.StrictMode>);
    fireEvent.click(screen.getByLabelText('Add 1 chip'));
    fireEvent.click(screen.getByText('Deal'));
    fireEvent.click(screen.getByText('Hit'));
    expect(screen.getByText('Double')).toBeDisabled();
    expect(screen.getByText('Surrender')).toBeDisabled();
    fireEvent.click(screen.getByText('Stand'));
    expect(screen.getByText(/Results: P1 LOSE/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Repeat 1'));
    fireEvent.click(screen.getByText('Deal'));
    expect(screen.getByText('Hit')).toBeInTheDocument();
  });

  test('insurance button only appears when dealer shows an ace', () => {
    const deckWithAce = [card('10'), card('9'), card('A'), card('5')];
    render(<Blackjack testDeck={deckWithAce} windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByLabelText('Add 1 chip'));
    fireEvent.click(screen.getByText('Deal'));
    expect(screen.getByText('Take Insurance')).toBeInTheDocument();
  });

  test('insurance button stays hidden without an ace up', () => {
    const deckWithoutAce = [card('10'), card('9'), card('9'), card('5')];
    render(<Blackjack testDeck={deckWithoutAce} windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByLabelText('Add 1 chip'));
    fireEvent.click(screen.getByText('Deal'));
    expect(screen.queryByText('Take Insurance')).toBeNull();
  });

  test('practice mode hides the running count before submission', () => {
    render(<Blackjack windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByText('Practice Count'));
    expect(screen.getByText('Count hidden until you submit.')).toBeInTheDocument();
    expect(screen.queryByText(/RC:/)).toBeNull();
  });

  test('show count reveals true count indicator', () => {
    render(<Blackjack windowMeta={{ isFocused: true }} />);
    fireEvent.click(screen.getByText('Show Count'));
    expect(screen.getByText(/TC:/)).toBeInTheDocument();
  });
});
