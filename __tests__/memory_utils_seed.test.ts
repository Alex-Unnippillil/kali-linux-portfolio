import { createDeck, createSeededRng, createThemeDeck, generateSeed } from '../components/apps/memory_utils';

test('short packs fill every slot with exactly two of each distinct motif', () => {
  const deck = createThemeDeck(6, 'flags', ['a.png', 'a.png', 'b.png'], createSeededRng('short'));
  expect(deck).toHaveLength(36);
  const ids = new Set(deck.map(card => card.pairId));
  expect(ids.size).toBe(18);
  for (const id of ids) expect(deck.filter(card => card.pairId === id)).toHaveLength(2);
});

test('large monochrome decks have distinct symbols for all pairs', () => {
  expect(new Set(createDeck(6, 'pattern', 'mono', 'shapes').map(card => card.value)).size).toBe(18);
});

describe('memory deck seeding', () => {
  test('same seed yields same deck order', () => {
    const seed = 'abc123';
    const first = createDeck(4, 'emoji', 'vibrant', seed);
    const second = createDeck(4, 'emoji', 'vibrant', seed);
    expect(first.map((c) => c.pairId)).toEqual(second.map((c) => c.pairId));
    expect(first).not.toBe(second);
  });

  test('different seeds yield different order', () => {
    const first = createDeck(4, 'letters', 'vibrant', 'seed-one');
    const second = createDeck(4, 'letters', 'vibrant', 'seed-two');
    expect(first.map((c) => c.pairId)).not.toEqual(second.map((c) => c.pairId));
  });

  test('generateSeed returns a string', () => {
    const seed = generateSeed();
    expect(typeof seed).toBe('string');
    expect(seed.length).toBeGreaterThan(0);
  });
});
