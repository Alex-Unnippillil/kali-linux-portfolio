import React, { useCallback, useEffect, useRef, useState } from 'react';
import usePersistentState from '../../../hooks/usePersistentState';
import { getHiLoDelta, Shoe } from './engine';

const getDeltaLabel = (delta) => {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `${delta}`;
  return '0';
};

const PracticeCount = ({
  onExit,
  showExit = true,
  showNewShoe = true,
  streakStorageKey = 'bj_best_streak',
  revealStorageKey = 'bj_reveal_count',
  className = '',
  title = 'Practice Count',
  onBestStreakChange,
}) => {
  const [shoe] = useState(() => new Shoe(1));
  const started = useRef(false);
  const [card, setCard] = useState(null);
  const [guess, setGuess] = useState('');
  const [feedback, setFeedback] = useState('');
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = usePersistentState(
    streakStorageKey,
    0,
    (v) => typeof v === 'number',
  );
  const [revealEnabled, setRevealEnabled] = usePersistentState(
    revealStorageKey,
    false,
    (v) => typeof v === 'boolean',
  );
  const [newShoe, setNewShoe] = useState(true);
  const [answer, setAnswer] = useState(null);
  const [runningCount, setRunningCount] = useState(shoe.runningCount);
  const [composition, setComposition] = useState({ ...shoe.composition });
  const revealTimeoutRef = useRef(null);

  const drawCard = useCallback(() => {
    const previous = shoe.shuffleCount;
    setCard(shoe.draw());
    setNewShoe(previous !== shoe.shuffleCount || shoe.dealt === 2);
    setRunningCount(shoe.runningCount);
    setComposition({ ...shoe.composition });
  }, [shoe]);

  const resetShoe = useCallback(() => {
    clearTimeout(revealTimeoutRef.current);
    setGuess('');
    shoe.shuffle();
    setStreak(0);
    setFeedback('');
    setAnswer(null);
    drawCard();
  }, [drawCard, shoe]);

  const scheduleNextCard = useCallback(() => {
    if (revealTimeoutRef.current) {
      clearTimeout(revealTimeoutRef.current);
    }
    revealTimeoutRef.current = setTimeout(() => {
      setAnswer(null);
      setFeedback('');
      drawCard();
    }, 1200);
  }, [drawCard]);

  useEffect(() => {
    // Strict Mode restarts effects. The player must see every counted card.
    if (!started.current) {
      started.current = true;
      drawCard();
    }
    return () => {
      if (revealTimeoutRef.current) {
        clearTimeout(revealTimeoutRef.current);
      }
    };
  }, [drawCard]);

  useEffect(() => {
    if (onBestStreakChange) {
      onBestStreakChange(bestStreak);
    }
  }, [bestStreak, onBestStreakChange]);

  const canSubmit = card && !answer && guess.trim() !== '' && Number.isSafeInteger(Number(guess));
  const submitGuess = () => {
    if (!canSubmit) return;
    const parsedGuess = Number(guess);
    const actual = shoe.runningCount;
    const delta = getHiLoDelta(card);
    const correct = parsedGuess === actual;
    if (correct) {
      const next = streak + 1;
      setStreak(next);
      setBestStreak((best) => Math.max(best, next));
      setFeedback(`Correct! Count is ${actual}.`);
    } else {
      setStreak(0);
      setFeedback(`Not quite. Count is ${actual}.`);
    }
    setGuess('');
    setAnswer({
      actual,
      delta,
      cardLabel: `${card.value}${card.suit}`,
    });
    scheduleNextCard();
  };

  const shouldReveal = revealEnabled || answer;

  return (
    <div
      className={`flex h-full w-full flex-col items-center overflow-y-auto gap-2 bg-[color:color-mix(in_srgb,var(--color-surface)_65%,transparent)] p-4 text-kali-text select-none ${className}`}
    >
      <div className="text-xs uppercase tracking-[0.2em] text-kali-control">{title}</div>
      <p className="text-center text-sm text-kali-muted">
        {newShoe && <strong>New shoe. Start at 0. </strong>}
        Add 1 for 2–6, subtract 1 for 10 to ace. Keep the count for 7–9.
      </p>
      {card && <div className="text-4xl" aria-label="Current card">{`${card.value}${card.suit}`}</div>}
      <input
        type="number"
        value={guess}
        readOnly={Boolean(answer)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.repeat) submitGuess();
        }}
        onChange={(e) => setGuess(e.target.value)}
        className="w-28 rounded border border-[color:var(--kali-border)] bg-[var(--kali-surface)] px-2 py-1 text-center text-kali-text transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
        aria-label="Enter running count guess"
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          className="rounded bg-kali-muted px-3 py-1 text-sm font-medium text-kali-text transition-colors hover:bg-kali-primary hover:text-kali-inverse focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus disabled:cursor-not-allowed disabled:opacity-50"
          onClick={submitGuess}
          disabled={!canSubmit}
        >
          Submit
        </button>
        {showNewShoe && (
          <button
            type="button"
            className="rounded bg-kali-muted px-3 py-1 text-sm font-medium text-kali-text transition-colors hover:bg-kali-primary hover:text-kali-inverse focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
            onClick={resetShoe}
          >
            New Shoe
          </button>
        )}
        {showExit && (
          <button
            type="button"
            className="rounded bg-kali-muted px-3 py-1 text-sm font-medium text-kali-text transition-colors hover:bg-kali-primary hover:text-kali-inverse focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
            onClick={onExit}
          >
            Exit
          </button>
        )}
      </div>
      <label className="flex items-center gap-2 text-xs uppercase tracking-wide text-kali-control">
        <input
          type="checkbox"
          checked={revealEnabled}
          onChange={(e) => setRevealEnabled(e.target.checked)}
          aria-label="Reveal running count"
        />
        Reveal count
      </label>
      {feedback && (
        <div className="text-center text-sm" aria-live="polite">
          {feedback}
        </div>
      )}
      {answer && (
        <div className="text-center text-xs text-kali-text">
          Hi-Lo impact for {answer.cardLabel}: {getDeltaLabel(answer.delta)}
        </div>
      )}
      <div className="text-sm sm:text-base">Streak: {streak}</div>
      <div className="text-sm sm:text-base">Best: {bestStreak}</div>
      {shouldReveal ? (
        <>
          <div className="text-sm sm:text-base">RC: {runningCount}</div>
          <div className="text-center text-xs sm:text-sm">
            {Object.entries(composition)
              .map(([value, count]) => `${value}:${count}`)
              .join(' ')}
          </div>
        </>
      ) : (
        <div className="text-xs text-kali-muted">Count hidden until you submit.</div>
      )}
    </div>
  );
};

export default PracticeCount;
