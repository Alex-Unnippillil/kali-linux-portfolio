import { type Card, suits } from '../components/apps/solitaire/engine';
import { canPick, dealRow, dealVariant, hasWon, moveCards } from '../components/apps/solitaire/variants';

const make = (value: number, suit: Card['suit'] = '♠', faceUp = true): Card => ({
  suit, value, faceUp, color: suit === '♥' || suit === '♦' ? 'red' : 'black',
});
const start = { area: 'column', pile: 0, index: 0 } as const;
const dest = { area: 'column', pile: 1 } as const;
const slot = { area: 'reserve', pile: 0 } as const;
const base = { area: 'foundation', pile: 0 } as const;

test('FreeCell deals a full deck with four empty cells', () => {
  const deal = dealVariant('freecell', 50);
  expect(deal.columns.map((p) => p.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
  expect(new Set(deal.columns.flat().map((c) => c.suit + c.value)).size).toBe(52);
  expect(deal.columns.flat().every((c) => c.faceUp)).toBe(true);
  expect(deal.reserve).toEqual([null, null, null, null]);
});

test('FreeCell accepts one card per cell and builds matching foundations in order', () => {
  const state = dealVariant('freecell', 6);
  state.columns[0] = [make(2), make(1)];
  const stored = moveCards(state, { ...start, index: 1 }, slot);
  expect(stored.reserve[0]).toEqual(make(1));
  expect(state.reserve[0]).toBeNull();
  expect(moveCards(stored, start, slot)).toBe(stored);
  expect(moveCards(stored, start, base)).toBe(stored);
  expect(moveCards(stored, slot, { ...base, pile: 1 })).toBe(stored);
  const built = moveCards(moveCards(stored, slot, base), start, base);
  expect(built.foundations).toEqual([2, 0, 0, 0]);
  expect(built.moves).toBe(3);
});

test('FreeCell requires an alternating run and excludes the destination from spare columns', () => {
  const state = dealVariant('freecell', 7);
  state.columns[0] = [make(6), make(5, '♣')];
  expect(canPick(state, start)).toBe(false);
  state.columns[0] = [make(6), make(5, '♥')];
  state.columns[1] = [];
  state.reserve = suits.map((suit) => make(12, suit));
  expect(moveCards(state, start, dest)).toBe(state);
  state.columns[2] = [];
  expect(moveCards(state, start, dest).columns[1]).toEqual(state.columns[0]);
  state.columns[1] = [make(7)];
  expect(moveCards(state, start, dest)).toBe(state);
  state.columns[1] = [make(7, '♥')];
  expect(moveCards(state, start, dest).columns[1]).toHaveLength(3);
});

test('one-suit Spider deals 104 cards and requires a full tableau to draw each row', () => {
  let game = dealVariant('spider', 8);
  const cards = [...game.columns.flat(), ...game.stock];
  expect(cards).toHaveLength(104);
  for (let rank = 1; rank <= 13; rank++) {
    expect(cards.filter((c) => c.value === rank && c.suit === '♠')).toHaveLength(8);
  }
  expect(cards.filter((c) => c.faceUp)).toHaveLength(10);
  const empty = { ...game, columns: [[], ...game.columns.slice(1)] };
  expect(dealRow(empty)).toBe(empty);
  for (let i = 0; i < 5; i++) game = dealRow(game);
  expect(game.stock).toHaveLength(0);
  expect(game.moves).toBe(5);
  expect(dealRow(game)).toBe(game);
});

test('moving an ace completes a Spider run and turns over exposed cards', () => {
  const game = dealVariant('spider', 12);
  game.columns[0] = [make(7, '♠', false), make(1)];
  game.columns[1] = [make(5, '♠', false), ...Array.from({ length: 12 }, (_, i) => make(13 - i))];
  game.runs = 6;
  expect(moveCards(game, start, dest)).toBe(game);
  const after = moveCards(game, { ...start, index: 1 }, dest);
  expect(after.runs).toBe(7);
  expect(after.columns[0]).toEqual([make(7)]);
  expect(after.columns[1]).toEqual([make(5)]);
  expect(hasWon(after)).toBe(false);
  expect(hasWon({ ...after, runs: 8 })).toBe(true);
});

test('FreeCell wins when all four foundations reach the king', () => {
  const game = dealVariant('freecell', 12);
  game.columns = [[make(13)], [], [], [], [], [], [], []];
  game.foundations = [12, 13, 13, 13];
  expect(hasWon(game)).toBe(false);
  expect(hasWon(moveCards(game, start, base))).toBe(true);
});
