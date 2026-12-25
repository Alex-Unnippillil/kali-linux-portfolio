import { type Card, createDeck, suits } from './engine';

export type VariantName = 'freecell' | 'spider';
export type VariantState = {
  kind: VariantName;
  columns: Card[][];
  reserve: (Card | null)[];
  foundations: number[];
  stock: Card[];
  runs: number;
  moves: number;
};

export type Source =
  | { area: 'column'; pile: number; index: number }
  | { area: 'reserve'; pile: number };
export type Destination = { area: 'column' | 'reserve' | 'foundation'; pile: number };

export function dealVariant(kind: VariantName, seed?: number): VariantState {
  const spider = kind === 'spider';
  const deck: Card[] = spider
    ? [...createDeck(seed), ...createDeck(seed === undefined ? undefined : seed + 1)]
      .map((card) => ({ ...card, suit: '♠', color: 'black' }))
    : createDeck(seed);
  const columns = Array.from({ length: spider ? 10 : 8 }, (_, i) => {
    const count = (spider ? 5 : 6) + Number(i < 4);
    return deck.splice(-count).map((card, row) => ({ ...card, faceUp: !spider || row === count - 1 }));
  });
  return {
    kind, columns, stock: deck, moves: 0, runs: 0,
    reserve: spider ? [] : [null, null, null, null],
    foundations: spider ? [] : [0, 0, 0, 0],
  };
}

export function hasWon(state: VariantState) {
  return state.kind === 'spider'
    ? state.runs === 8
    : state.foundations.every((rank) => rank === 13);
}

function follows(lower: Card, upper: Card, kind: VariantName) {
  return lower.faceUp && upper.faceUp && upper.value === lower.value + 1
    && (kind === 'spider' || lower.color !== upper.color);
}

export function canPick(state: VariantState, source: Source) {
  if (source.area === 'reserve') return Boolean(state.reserve[source.pile]);
  const column = state.columns[source.pile];
  if (!column?.[source.index]?.faceUp) return false;
  for (let i = source.index + 1; i < column.length; i++) {
    if (!follows(column[i], column[i - 1], state.kind)) return false;
  }
  return true;
}

function finish(state: VariantState): VariantState {
  let runs = state.runs;
  const columns = state.columns.map((column) => {
    if (state.kind === 'freecell') return column;
    let cards = column;
    while (cards.length) {
      const last = cards.length - 1;
      if (!cards[last].faceUp) {
        cards = [...cards.slice(0, last), { ...cards[last], faceUp: true }];
      }
      if (cards.length < 13 || !cards.slice(-13).every((c, i) => c.faceUp && c.value === 13 - i)) break;
      cards = cards.slice(0, -13);
      runs++;
    }
    return cards;
  });
  return { ...state, columns, runs, moves: state.moves + 1 };
}

export function dealRow(state: VariantState): VariantState {
  if (state.kind !== 'spider' || !state.stock.length || state.columns.some((pile) => !pile.length)) return state;
  const rows = state.stock.slice(-10);
  const columns = state.columns.map((pile, i) => [...pile, { ...rows[i], faceUp: true }]);
  return finish({ ...state, columns, stock: state.stock.slice(0, -10) });
}

export function moveCards(state: VariantState, source: Source, target: Destination): VariantState {
  if (!canPick(state, source) || (source.area === target.area && source.pile === target.pile)) return state;
  const columns = state.columns.slice();
  const reserve = state.reserve.slice();
  const foundations = state.foundations.slice();
  const cards = source.area === 'column'
    ? columns[source.pile].slice(source.index)
    : [reserve[source.pile]!];
  const dest = target.pile;
  if (target.area === 'reserve') {
    if (cards.length !== 1 || reserve[dest] !== null) return state;
    reserve[dest] = cards[0];
  } else if (target.area === 'foundation') {
    if (cards.length !== 1 || suits[dest] !== cards[0].suit || foundations[dest] + 1 !== cards[0].value) return state;
    foundations[dest]++;
  } else {
    const pile = columns[dest];
    if (!pile || (pile.length && !follows(cards[0], pile[pile.length - 1], state.kind))) return state;
    if (state.kind === 'freecell') {
      // Free cells each hold one card. Every spare column doubles the
      // transferable run length. The destination cannot serve as a spare.
      const emptyCells = reserve.filter((c) => !c).length;
      const spares = columns.filter((p, i) => !p.length && i !== dest).length;
      if (cards.length > (emptyCells + 1) * 2 ** spares) return state;
    }
    columns[dest] = [...pile, ...cards];
  }
  if (source.area === 'column') columns[source.pile] = columns[source.pile].slice(0, source.index);
  else reserve[source.pile] = null;
  return finish({ ...state, columns, reserve, foundations });
}
