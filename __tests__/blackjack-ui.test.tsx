import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Blackjack from '../components/apps/blackjack';

const card = (value: string) => ({ suit: '\u2660', value });

describe('Blackjack UI', () => {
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
