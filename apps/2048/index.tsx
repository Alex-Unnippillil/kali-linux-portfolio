'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { logEvent } from '../../utils/analytics';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { getDailySeed } from '../../utils/dailySeed';
import { boardsEqual, moveDown, moveLeft, moveRight, moveUp } from '../games/_2048/logic';

const SIZE = 4;
const directions = { ArrowLeft: moveLeft, ArrowRight: moveRight, ArrowUp: moveUp, ArrowDown: moveDown };
type Direction = keyof typeof directions;
type Frame = { board: number[][]; score: number; seed: number };
type Replay = { date: string; moves: string[]; boardType: 'classic' | 'hex'; hard: boolean };

// simple seeded PRNG
const mulberry32 = (seed: number) => Object.assign(() => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}, { snapshot: () => seed });

// convert string seed to 32-bit number
const hashSeed = (str: string): number => {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(31, h) + str.charCodeAt(i);
  }
  return h >>> 0;
};

const hasMoves = (board: number[][]) => {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c] === 0) return true;
      if (c < SIZE - 1 && board[r][c] === board[r][c + 1]) return true;
      if (r < SIZE - 1 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
};

const checkHighest = (board: number[][]) => {
  let m = 0;
  board.forEach((row) => row.forEach((v) => { if (v > m) m = v; }));
  return m;
};

const addRandomTile = (b: number[][], rand: () => number): [number, number] | null => {
  const empty: [number, number][] = [];
  b.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell === 0) empty.push([r, c]);
    })
  );
  if (empty.length === 0) return null;
  const [r, c] = empty[Math.floor(rand() * empty.length)];
  b[r][c] = rand() < 0.9 ? 2 : 4;
  return [r, c];
};

const tileColors: Record<number, string> = {
  2: 'bg-amber-200 text-slate-950',
  4: 'bg-amber-300 text-slate-950',
  8: 'bg-orange-400 text-slate-950',
  16: 'bg-rose-400 text-slate-950',
  32: 'bg-rose-700 text-white',
  64: 'bg-fuchsia-700 text-white',
  128: 'bg-indigo-600 text-white',
  256: 'bg-sky-600 text-white',
  512: 'bg-cyan-300 text-slate-950',
  1024: 'bg-teal-300 text-slate-950',
  2048: 'bg-emerald-300 text-slate-950',
  4096: 'bg-lime-200 text-slate-950',
};

const DB_NAME = '2048';
const STORE_NAME = 'replays';

const saveReplay = (replay: Replay): Promise<void> => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onerror = () => reject(req.error);
  req.onblocked = () => reject(new Error('Replay database is in use'));
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
    }
  };
  req.onsuccess = () => {
    const db = req.result;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore(STORE_NAME).add(replay);
    } catch (error) {
      reject(error);
    } finally {
      db.close();
    }
  };
});

const Page2048 = () => {
  const prefersReducedMotion = usePrefersReducedMotion();
  // Skip tile transition classes if the user prefers reduced motion
  const rngRef = useRef(mulberry32(0));
  const seedRef = useRef(0);
  const [board, setBoard] = useState<number[][]>(
    Array.from({ length: SIZE }, () => Array(SIZE).fill(0))
  );
  const [hard, setHard] = useState(false);
  const [timer, setTimer] = useState(3);
  const [currentScore, setCurrentScore] = useState(0);
  const [replayWarning, setReplayWarning] = useState(false);
  const [ready, setReady] = useState(false);
  const submitted = useRef(false);
  const start = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [highest, setHighest] = useState(0);
  const [boardType, setBoardType] = useState<'classic' | 'hex'>('classic');
  const [won, setWon] = useState(false);
  const [lost, setLost] = useState(false);
  const [history, setHistory] = useState<Frame[]>([]);
  const [mergeHighlights, setMergeHighlights] = useState<string[]>([]);
  const mergeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [spawnHighlight, setSpawnHighlight] = useState<string | null>(null);
  const spawnTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const seedStr = await getDailySeed('2048').catch(() => new Date().toISOString().slice(0,10));
      const seed = hashSeed(seedStr);
      const rand = mulberry32(seed);
      const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
      addRandomTile(b, rand);
      addRandomTile(b, rand);
      if (!mounted) return;
      setBoard(b);
      setHighest(checkHighest(b));
      setReady(true);
      rngRef.current = rand;
      seedRef.current = seed;
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !hard || won || lost) return;
    // Only a valid move, undo or restart gives a fresh three seconds.
    const tick = setInterval(() => setTimer(t => Math.max(0, t - 1)), 1000);
    const deadline = setTimeout(() => {
      setTimer(0);
      setLost(true);
    }, 3000);
    return () => {
      clearInterval(tick);
      clearTimeout(deadline);
    };
  }, [hard, moves, ready, won, lost]);

  const handleMove = useCallback(
    (dir: Direction) => {
      if (won || lost || !ready) return;
      const { board: moved, merges, score } = directions[dir](board);
      if (boardsEqual(board, moved)) return;
      const previous = { board, score: currentScore, seed: rngRef.current.snapshot() };
      setHistory(h => [...h, previous]);
      setCurrentScore(currentScore + score);
      const spawn = addRandomTile(moved, rngRef.current);
      const newHighest = checkHighest(moved);
      if ((newHighest === 2048 || newHighest === 4096) && newHighest > highest) {
        logEvent({ category: '2048', action: 'post_score', value: newHighest, label: boardType });
      }
      setHighest(newHighest);
      setBoard(moved);
      setMoves((m) => [...m, dir]);
      if (mergeTimeoutRef.current) {
        clearTimeout(mergeTimeoutRef.current);
        mergeTimeoutRef.current = null;
      }
      setMergeHighlights(merges.map(([r, c]) => r + '-' + c));
      mergeTimeoutRef.current = setTimeout(
        () => setMergeHighlights([]),
        prefersReducedMotion ? 600 : 350
      );
      if (spawnTimeoutRef.current) {
        clearTimeout(spawnTimeoutRef.current);
        spawnTimeoutRef.current = null;
      }
      setSpawnHighlight(spawn ? `${spawn[0]}-${spawn[1]}` : null);
      if (spawn) {
        spawnTimeoutRef.current = setTimeout(
          () => setSpawnHighlight(null),
          prefersReducedMotion ? 600 : 350
        );
      }
      setTimer(3);
      if (newHighest === 2048 && highest < 2048) setWon(true);
      else if (!hasMoves(moved)) setLost(true);
    },
    [board, won, lost, ready, highest, boardType, currentScore, prefersReducedMotion]
  );

  const clearHighlights = useCallback(() => {
    if (mergeTimeoutRef.current) clearTimeout(mergeTimeoutRef.current);
    if (spawnTimeoutRef.current) clearTimeout(spawnTimeoutRef.current);
    setMergeHighlights([]);
    setSpawnHighlight(null);
  }, []);

  const handleUndo = useCallback(() => {
    const previous = history[history.length - 1];
    if (!previous) return;
    rngRef.current = mulberry32(previous.seed);
    setBoard(previous.board);
    setCurrentScore(previous.score);
    setHistory(h => h.slice(0, -1));
    setMoves(m => m.slice(0, -1));
    setHighest(checkHighest(previous.board));
    setWon(false);
    setLost(false);
    setTimer(3);
    clearHighlights();
  }, [history, clearHighlights]);

  const restart = useCallback(() => {
    if (!ready) return;
    const rand = mulberry32(seedRef.current);
    rngRef.current = rand;
    const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    addRandomTile(b, rand);
    addRandomTile(b, rand);
    setBoard(b);
    setMoves([]);
    setHistory([]);
    setWon(false);
    setLost(false);
    setHighest(checkHighest(b));
    setCurrentScore(0);
    setTimer(3);
    clearHighlights();
  }, [ready, clearHighlights]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
      if (e.target instanceof HTMLElement && e.target.closest('select, textarea, [contenteditable=true], input:not([type=checkbox])')) return;
      if (Object.prototype.hasOwnProperty.call(directions, e.key)) {
        e.preventDefault();
        handleMove(e.key as Direction);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        restart();
        return;
      }
      if (['u', 'U', 'Backspace'].includes(e.key)) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMove, restart, handleUndo]);

  const close = () => {
    if (typeof document !== 'undefined') {
      const button = document.getElementById('close-2048');
      if (button) button.click();
      else window.location.assign('/');
    }
  };

  const displayCell = (v: number) => {
    if (v === 0) return '';
    if (boardType === 'hex') return v.toString(16).toUpperCase();
    return v;
  };

  useEffect(
    () => () => {
      if (mergeTimeoutRef.current) clearTimeout(mergeTimeoutRef.current);
      if (spawnTimeoutRef.current) clearTimeout(spawnTimeoutRef.current);
      mergeTimeoutRef.current = null;
      spawnTimeoutRef.current = null;
    },
    []
  );

  const renderTileStyles = (key: string, hasValue: boolean) => {
    const isMerged = mergeHighlights.includes(key);
    const isSpawned = spawnHighlight === key;
    const emphasisBase = isMerged
      ? 'ring-2 ring-[color:color-mix(in_srgb,var(--color-warning)_70%,transparent)] ring-offset-2 ring-offset-[color:var(--kali-bg)]'
      : isSpawned
        ? 'ring-2 ring-[color:color-mix(in_srgb,var(--color-control-accent)_70%,transparent)] ring-offset-2 ring-offset-[color:var(--kali-bg)]'
        : '';
    const motionStyles = prefersReducedMotion
      ? ''
      : isMerged
        ? 'scale-105'
        : isSpawned
          ? 'scale-110'
          : '';
    return [
      'h-full w-full rounded-lg font-semibold flex items-center justify-center text-2xl md:text-3xl transition-colors',
      prefersReducedMotion ? '' : 'transition-transform duration-200 ease-out',
      emphasisBase,
      motionStyles,
      hasValue ? '' : 'text-[color:color-mix(in_srgb,var(--kali-text)_45%,transparent)]',
    ]
      .filter(Boolean)
      .join(' ');
  };

  useEffect(() => {
    if (!won && !lost) {
      submitted.current = false;
      setReplayWarning(false);
      return;
    }
    if (submitted.current) return;
    submitted.current = true;
    void saveReplay({ date: new Date().toISOString(), moves, boardType, hard })
      .catch(() => setReplayWarning(true));
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT !== 'true' && process.env.NEXT_PUBLIC_SUPABASE_URL) {
      fetch('/api/leaderboard/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          game: '2048',
          username: 'Anonymous',
          score: highest,
        }),
      }).catch(() => {
        // ignore network errors
      });
    }
  }, [won, lost, moves, boardType, hard, highest]);

  return (
    <div className="daily w-full overflow-auto">
      <main>
        <header>
          <div className="space-y-1">
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--kali-text)]">2048</h1>
            <p className="text-sm text-[color:color-mix(in_srgb,var(--kali-text)_70%,transparent)]">
              Swipe or use arrow keys to merge equal tiles. Hard mode gives you three seconds per move.
            </p>
          </div>
          <div className="stats flex gap-2">
            <div className="rounded-lg bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] px-3 py-2 text-right">
              <div className="text-[0.65rem] uppercase tracking-[0.2em] text-[color:color-mix(in_srgb,var(--kali-text)_60%,transparent)]">Best Tile</div>
              <div className="text-lg font-semibold text-[var(--kali-text)]">{highest || 0}</div>
            </div>
            <div className="rounded-lg bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] px-3 py-2 text-right">
              <div className="text-[0.65rem] uppercase tracking-[0.2em] text-[color:color-mix(in_srgb,var(--kali-text)_60%,transparent)]">Score</div>
              <div className="text-lg font-semibold text-[var(--kali-text)]" data-testid="daily-score">{currentScore}</div>
            </div>
            <div className="rounded-lg bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent)] px-3 py-2 text-right">
              <div className="text-[0.65rem] uppercase tracking-[0.2em] text-[color:color-mix(in_srgb,var(--kali-text)_60%,transparent)]">Moves</div>
              <div className="text-lg font-semibold text-[var(--kali-text)]">{moves.length}</div>
            </div>
            {hard && (
              <div className="rounded-lg bg-[color:color-mix(in_srgb,var(--color-warning)_35%,var(--kali-panel))] px-3 py-2 text-right">
                <div className="text-[0.65rem] uppercase tracking-[0.2em] text-[color:color-mix(in_srgb,var(--color-warning)_70%,var(--kali-text))]">Countdown</div>
                <div className="text-lg font-semibold text-[color:color-mix(in_srgb,var(--color-warning)_80%,var(--kali-text))]">{timer}</div>
              </div>
            )}
          </div>
        </header>
        <section aria-label="Game controls" className="flex flex-wrap gap-2">
          <button
            className="rounded-md bg-[color:color-mix(in_srgb,var(--kali-control)_24%,var(--kali-panel))] px-4 py-2 text-sm font-medium text-[var(--kali-text)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--kali-control)_32%,var(--kali-panel))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--kali-bg)]"
            onClick={restart}
          >
            Restart
          </button>
          <button
            className="rounded-md bg-[color:color-mix(in_srgb,var(--kali-control)_24%,var(--kali-panel))] px-4 py-2 text-sm font-medium text-[var(--kali-text)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--kali-control)_32%,var(--kali-panel))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--kali-bg)]"
            disabled={!history.length}
            onClick={handleUndo}
          >
            Undo
          </button>
          <div className="flex items-center gap-2 rounded-md bg-[color:color-mix(in_srgb,var(--kali-panel)_80%,transparent)] px-3 py-2 text-sm text-[var(--kali-text)]">
            <input
              type="checkbox"
              checked={hard}
              onChange={(e) => { setTimer(3); setHard(e.target.checked); }}
              className="h-4 w-4 rounded border-[color:color-mix(in_srgb,var(--kali-control)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--kali-panel)_65%,transparent)] text-[color:var(--color-control-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--kali-bg)]"
              id="hard-mode-toggle"
              aria-label="Enable hard mode"
            />
            <label htmlFor="hard-mode-toggle" className="cursor-pointer select-none">
              Hard mode
            </label>
          </div>
          <select
            className="rounded-md border border-[color:color-mix(in_srgb,var(--kali-control)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--kali-panel)_85%,transparent)] px-3 py-2 text-sm font-medium text-[var(--kali-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--kali-bg)]"
            value={boardType}
            onChange={(e) => setBoardType(e.target.value === 'hex' ? 'hex' : 'classic')}
            aria-label="Tile notation"
          >
            <option value="classic">Classic</option>
            <option value="hex">Hex 2048</option>
          </select>
          <button
            className="rounded-md bg-[color:color-mix(in_srgb,var(--kali-control)_24%,var(--kali-panel))] px-4 py-2 text-sm font-medium text-[var(--kali-text)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--kali-control)_32%,var(--kali-panel))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--kali-bg)]"
            onClick={close}
          >
            Close
          </button>
        </section>
        <section
          aria-label="2048 board"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            start.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerCancel={() => { start.current = null; }}
          onPointerUp={event => {
            if (event.pointerId !== start.current?.pointerId) return;
            const dx = event.clientX - start.current.x;
            const dy = event.clientY - start.current.y;
            start.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
            if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
            else handleMove(dy > 0 ? 'ArrowDown' : 'ArrowUp');
          }}
          className="board"
        >
          <div className="grid grid-cols-4 gap-3">
            {board.map((row, rIdx) =>
              row.map((cell, cIdx) => {
                const key = `${rIdx}-${cIdx}`;
                const tileClassName = renderTileStyles(key, Boolean(cell));
                return (
                  <div
                    key={key}
                    className={`aspect-square w-full rounded-xl bg-[color:color-mix(in_srgb,var(--kali-panel)_55%,transparent)] p-1 ${
                      prefersReducedMotion ? '' : 'transition-colors'
                    }`}
                  >
                    <div
                      data-value={cell}
                      className={`${tileClassName} ${
                        cell
                          ? tileColors[cell] ||
                            'bg-[color:color-mix(in_srgb,var(--kali-panel)_82%,var(--kali-control)_18%)] text-[var(--kali-text)]'
                          : 'bg-[color:color-mix(in_srgb,var(--kali-panel)_35%,transparent)]'
                      }`}
                    >
                      {displayCell(cell)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
        {(won || lost) && (
          <div
            className={`rounded-xl border px-4 py-3 text-base font-semibold shadow-lg ${
              won
                ? 'border-[color:color-mix(in_srgb,var(--game-color-success)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--game-color-success)_22%,var(--kali-panel))] text-[color:color-mix(in_srgb,var(--game-color-success)_75%,var(--kali-text))]'
                : 'border-[color:color-mix(in_srgb,var(--game-color-danger)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--game-color-danger)_22%,var(--kali-panel))] text-[color:color-mix(in_srgb,var(--game-color-danger)_75%,var(--kali-text))]'
            }`}
            role="status"
            aria-live="polite"
          >
            {won
              ? 'You reached 2048!'
              : 'Game over. Restart to try the daily board again.'}
            {won && hasMoves(board) && <button type="button" onClick={() => { setWon(false); setTimer(3); }}>Continue</button>}
            {replayWarning && <p>Replay storage is unavailable on this device.</p>}
          </div>
        )}
      </main>
      <style jsx>{`
        .daily { height: 100dvh; container: daily / size; color: #ecf8ff;
          background: radial-gradient(ellipse at 26% 0, #183350, #081526 76%); }
        main { display: grid; gap: 14px; align-content: center; justify-content: center;
          grid-template-columns: minmax(0,480px); min-height: 100%; padding: 12px; }
        header p { font-size: 15px; color: #bdd3e8; }
        .stats { margin-top: 14px; }
        .stats > div { background: #102238; flex: 1; text-align: center; padding: 6px; }
        .stats > div > div:first-child { letter-spacing: normal; color: #bed4e8; }
        .stats > div > div:last-child { color: #a6f7de; }
        .board { border-radius: 18px; padding: 9px; container-type: inline-size; touch-action: none; user-select: none;
          width: 100%; background: #0b1b30; border: 1px solid #3c536b; box-shadow: 0 9px 28px #020c19; }
        .board > div { gap: clamp(5px,2.6cqw,11px); }
        .board > div > div { padding: 0; background: #19304a; }
        .board [data-value] { font: 750 7cqw system-ui; border-radius: 15%; letter-spacing: -.04em;
          box-shadow: inset 0 2px #ffffff40,inset 0 -4px #03152b24,0 2px 0 #020c19; }
        .board [data-value="0"] { background: transparent; box-shadow: inset 0 3px 7px #07182a99; }
        button, select, section > div.flex { background: #223c59; border: 1px solid #3a5979; border-radius: 9px;
          color: #ecf8ff; padding: 7px 9px; font-size: 14px; flex: 1 0 auto; }
        button:first-child, [role=status] button { background: #ffd775; color: #211706; font-weight: 600; }
        button:enabled:hover { filter: brightness(1.15); }
        button:disabled { opacity: .55; }
        [role=status] { grid-row: 2; border-color: #45637f; background: #102238; color: #f1f6ff; }
        [role=status] button { margin-left: 8px; }
        @container daily (min-width: 632px) {
          main { grid-template-columns: min(53cqw, max(200px,100cqh - 28px), 520px) minmax(230px,362px);
            grid-template-rows: 1fr auto auto 1fr; gap: 0 18px; }
          header { grid-area: 2/2; }
          section:first-of-type { grid-area: 3/2; margin-top: 14px; }
          .board { grid-area: 1/1/6/2; align-self: center; }
          [role=status] { grid-area: 4/2; margin-top: 12px; align-self: start; }
        }
      `}</style>
    </div>
  );
};

export default Page2048;
