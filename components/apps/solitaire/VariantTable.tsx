import React, { useEffect, useState } from 'react';
import { type Card, suits, valueToString } from './engine';
import {
  canPick, dealRow, dealVariant, hasWon, moveCards,
  type Destination, type Source, type VariantName, type VariantState,
} from './variants';
import styles from './variants.module.css';

type Session = { past: VariantState[]; game: VariantState; future: VariantState[] };
export type Sessions = Partial<Record<VariantName, Session>>;

type Props = {
  kind: VariantName;
  sessions: React.MutableRefObject<Sessions>;
  changeVariant: (kind: VariantName | 'klondike') => void;
};

const fresh = (kind: VariantName): Session => ({ game: dealVariant(kind), past: [], future: [] });
const name = (card: Card) => valueToString(card.value) + card.suit;

export default function VariantTable({ kind, sessions, changeVariant }: Props) {
  const [session, setSession] = useState(() => sessions.current[kind] ?? fresh(kind));
  const [selected, select] = useState<Source | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => { sessions.current[kind] = session; }, [kind, session, sessions]);
  const { game, past, future } = session;
  const won = hasWon(game);
  const spider = kind === 'spider';
  const canDeal = spider && game.stock.length > 0 && game.columns.every((pile) => pile.length);

  function update(next: Session) {
    select(null);
    setMessage('');
    setSession(next);
  }

  function play(next: VariantState) {
    if (next === game) return;
    update({ game: next, past: [...past.slice(-99), game], future: [] });
  }

  function activate(target: Destination, source?: Source) {
    if (selected) {
      const result = moveCards(game, selected, target);
      if (result !== game) return play(result);
      if (selected.area === target.area && selected.pile === target.pile) {
        select(null);
        setMessage('');
        return;
      }
    }
    if (source && canPick(game, source)) {
      select(source);
      setMessage('Choose a highlighted destination. Tap again to cancel.');
    } else {
      setMessage(selected ? 'Choose a highlighted destination.' : 'Choose a face-up card first.');
    }
  }

  const legal = (target: Destination) => selected && moveCards(game, selected, target) !== game;
  const instructions = spider
    ? 'Stack spades from king to ace. Complete eight runs to win.'
    : 'Stack alternating colors in descending order. Build each suit from ace to king.';

  return (
    <div
      className={styles.table}
      onKeyDown={(event) => {
        if (event.key === 'Escape') { select(null); setMessage(''); }
      }}
    >
      <div className={styles.layout}>
        <div className={styles.controls}>
          <select
            aria-label="Change solitaire variant"
            value={kind}
            onChange={(e) => changeVariant(e.target.value as VariantName | 'klondike')}
          >
            <option value="klondike">Klondike</option>
            <option value="spider">Spider</option>
            <option value="freecell">FreeCell</option>
          </select>
          <button type="button" disabled={!past.length} onClick={() => update({
            game: past[past.length - 1], past: past.slice(0, -1), future: [...future, game],
          })}>Undo</button>
          <button type="button" disabled={!future.length} onClick={() => update({
            game: future[future.length - 1], past: [...past, game], future: future.slice(0, -1),
          })}>Redo</button>
          <button type="button" onClick={() => update(fresh(kind))}>New deal</button>
          <span>Moves: {game.moves}</span>
        </div>
        <div role="status" className={styles.message}>
          {won ? 'You won! Start a new deal to play again.' : message || instructions}
        </div>
        {spider ? (
          <div className={styles.controls}>
            <button type="button" disabled={!canDeal} onClick={() => play(dealRow(game))}>
              Deal row ({game.stock.length / 10})
            </button>
            <span>Runs {game.runs}/8</span>
            {!canDeal && game.stock.length > 0 && <span>Fill all ten columns to deal.</span>}
          </div>
        ) : (
          <div className={styles.cells}>
            {game.reserve.map((card, pile) => {
              const slot = { area: 'reserve', pile } as const;
              return (
                <button
                  type="button"
                  key={pile}
                  aria-pressed={selected?.area === 'reserve' && selected.pile === pile}
                  aria-label={`Free cell ${pile + 1}, ${card ? name(card) : 'empty'}`}
                  data-open={legal(slot) || undefined}
                  data-color={card?.color}
                  onClick={() => activate(slot, slot)}
                >{card ? name(card) : 'Free'}</button>
              );
            })}
            {game.foundations.map((value, pile) => {
              const slot = { area: 'foundation', pile } as const;
              return (
                <button
                  type="button"
                  key={pile}
                  aria-label={`Foundation ${suits[pile]}, ${value ? valueToString(value) : 'empty'}`}
                  data-open={legal(slot) || undefined}
                  onClick={() => activate(slot)}
                >{value ? valueToString(value) : 'A'}{suits[pile]}</button>
              );
            })}
          </div>
        )}
        <div className={styles.columns} style={{ gridTemplateColumns: `repeat(${game.columns.length}, minmax(0, 1fr))` }}>
          {game.columns.map((cards, pile) => {
            const target = { area: 'column', pile } as const;
            const open = legal(target);
            return (
              <div key={pile} className={styles.column}>
                {!cards.length && (
                  <button
                    type="button"
                    aria-label={`Empty column ${pile + 1}`}
                    onClick={() => activate(target)}
                    data-open={open || undefined}
                  >+</button>
                )}
                {cards.map((card, index) => {
                  const source = { ...target, index };
                  const top = index === cards.length - 1;
                  const picked = selected?.area === 'column' && selected.pile === pile && index >= selected.index;
                  return (
                    <button
                      type="button"
                      key={index}
                      aria-label={`Column ${pile + 1}, ${card.faceUp ? name(card) : 'face down'}`}
                      aria-pressed={picked}
                      className={styles.card}
                      data-open={open && top || undefined}
                      data-color={card.faceUp ? card.color : 'back'}
                      disabled={!card.faceUp || (!canPick(game, source) && !open)}
                      onClick={() => activate(target, source)}
                    >
                      {card.faceUp && <span>{name(card)}</span>}
                      {card.faceUp && top && <strong aria-hidden="true">{card.suit}</strong>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
