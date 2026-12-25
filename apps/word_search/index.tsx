import React, { useCallback, useEffect, useState, useRef } from 'react';
import { z } from '../../lib/schema.js';
import { useRouter } from 'next/router';
import { generateGrid, createRNG } from './generator';
import type { Position, WordPlacement } from './types';
import { logGameStart, logGameEnd, logGameError } from '../../utils/analytics';
import GameLayout from '../../components/apps/GameLayout';
import { SettingsProvider, useSettings } from '../../components/apps/GameSettingsContext';
import { PUZZLE_PACKS, PackName } from '../../games/word-search/packs';
import ListImport from '../../games/word-search/components/ListImport';

const WORD_COUNT = 5;
const GRID_SIZE = 12;
const CELL_SIZE = 32; // SVG coordinates per cell

function key(p: Position) {
  return `${p.row}-${p.col}`;
}

function computePath(start: Position, end: Position): Position[] {
  const dx = Math.sign(end.col - start.col);
  const dy = Math.sign(end.row - start.row);
  const len = Math.max(Math.abs(end.col - start.col), Math.abs(end.row - start.row));
  if (dx !== 0 && dy !== 0 && Math.abs(end.col - start.col) !== Math.abs(end.row - start.row)) {
    return [start];
  }
  const path: Position[] = [];
  for (let i = 0; i <= len; i += 1) {
    path.push({ row: start.row + dy * i, col: start.col + dx * i });
  }
  return path;
}

const SAVE_KEY = 'game:word_search:save';
const LB_KEY = 'game:word_search:leaderboard';

const wordList = Object.values(PUZZLE_PACKS).flat();
const word = z.string().regex(/^[A-Z]+$/).max(GRID_SIZE);
const wordsSchema = z.array(word).min(1).max(GRID_SIZE ** 2);
const coordinate = z.number().int().min(0).max(GRID_SIZE - 1);
const hints = z.number().int().min(0).max(3).default(3);
const savedPuzzle = z.object({
  seed: z.string().min(1),
  words: wordsSchema,
  pack: z.string().default('custom'),
  allowBackwards: z.boolean().default(true),
  allowDiagonal: z.boolean().default(true),
  grid: z.array(z.array(z.string().regex(/^[A-Z]$/)).length(GRID_SIZE)).length(GRID_SIZE),
  placements: z.array(z.object({ word, positions: z.array(z.object({ row: coordinate, col: coordinate })).min(1) })),
  found: z.array(word),
  foundCells: z.array(z.string()),
  hintCells: z.array(z.string()).default([]),
  firstHints: hints, lastHints: hints,
  elapsed: z.number().int().nonnegative().default(0),
});

function pickWords(seed: string, pack: string) {
  if (Object.hasOwn(PUZZLE_PACKS, pack)) return PUZZLE_PACKS[pack];
  const rng = createRNG(seed);
  const pool = [...wordList];
  return Array.from({ length: WORD_COUNT }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}

interface WordSearchInnerProps {
  paused: boolean;
  getDailySeed?: () => Promise<string>;
}

const WordSearchInner: React.FC<WordSearchInnerProps> = ({ getDailySeed, paused }) => {
  const router = useRouter();
  const { seed: seedQuery, words: wordsQuery, backwards, diagonal } = router.query;
  const [seed, setSeed] = useState('');
  const [words, setWords] = useState<string[]>([]);
  const [grid, setGrid] = useState<string[][]>([]);
  const [placements, setPlacements] = useState<WordPlacement[]>([]);
  const [found, setFound] = useState<Set<string>>(new Set());
  const [foundCells, setFoundCells] = useState<Set<string>>(new Set());
  const [hintCells, setHintCells] = useState<Set<string>>(new Set());
  const [firstHints, setFirstHints] = useState(3);
  const [lastHints, setLastHints] = useState(3);
  const [selecting, setSelecting] = useState(false);
  const [start, setStart] = useState<Position | null>(null);
  const [selection, setSelection] = useState<Position[]>([]);
  const [error, setError] = useState('');
  const startRef = useRef<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const cellRefs = useRef<(HTMLDivElement | null)[][]>([]);
  const { quality, setQuality, highContrast, setHighContrast } = useSettings();
  const [pack, setPack] = useState<PackName | 'random' | 'custom'>('random');
  const [allowBackwards, setAllowBackwards] = useState(true);
  const [allowDiagonal, setAllowDiagonal] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [announce, setAnnounce] = useState('');

  const [notice, setNotice] = useState('');
  const [focus, setFocus] = useState(0);
  const initialized = useRef(false);
  const protectSave = useRef(false);
  const clock = useRef(0);
  const finished = words.length > 0 && found.size === words.length;
  const drag = useRef<Position | null>(null);
  const elapsedNow = () => Math.floor((clock.current + (startRef.current ? Date.now() - startRef.current : 0)) / 1000);

  const clearSelection = useCallback(() => {
    setStart(null);
    setSelecting(false);
    setSelection([]);
    drag.current = null;
  }, []);

  const begin = useCallback((nextSeed: string, list: string[], nextPack: string, reverse: boolean, diagonals: boolean) => {
    const unique = Array.from(new Set(list.map(item => item.toUpperCase())));
    if (!wordsSchema.safeParse(unique).success) {
      setError('Use letters only, with 1 to 12 letters per word.');
      return;
    }
    const puzzle = generateGrid(unique, GRID_SIZE, nextSeed, { allowBackwards: reverse, allowDiagonal: diagonals });
    if (puzzle.placements.length !== unique.length) {
      setError('This list does not fit. Try fewer words or a different board.');
      return;
    }
    protectSave.current = false;
    clearSelection();
    setError('');
    setNotice('');
    setSeed(nextSeed);
    setPack(nextPack);
    setWords(unique);
    setAllowBackwards(reverse);
    setAllowDiagonal(diagonals);
    setGrid(puzzle.grid);
    setPlacements(puzzle.placements);
    setFound(new Set());
    setFoundCells(new Set());
    setHintCells(new Set());
    setFirstHints(3);
    setLastHints(3);
    clock.current = 0;
    startRef.current = 0;
    setElapsed(0);
    logGameStart('word_search');
    return unique;
  }, [clearSelection]);

  const loadGame = useCallback((requestedSeed?: string, requestedWords?: string[]) => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = savedPuzzle.parse(JSON.parse(raw));
      if (requestedSeed && data.seed !== requestedSeed) return false;
      if (requestedWords?.length && requestedWords.join(',') !== data.words.join(',')) return false;
      if (requestedSeed && (data.allowBackwards !== (backwards !== '0') || data.allowDiagonal !== (diagonal !== '0'))) return false;
      if (!data.words.every(w => data.placements.some(p => p.word === w &&
          p.positions.map(pos => data.grid[pos.row][pos.col]).join('') === w))) throw new Error('Missing word');
      clearSelection();
      setError('');
      setSeed(data.seed);
      setPack(data.pack === 'random' || Object.hasOwn(PUZZLE_PACKS, data.pack) ? data.pack : 'custom');
      setWords(data.words);
      setAllowBackwards(data.allowBackwards);
      setAllowDiagonal(data.allowDiagonal);
      setGrid(data.grid);
      setPlacements(data.placements);
      setFound(new Set(data.found.filter(w => data.words.includes(w))));
      setFoundCells(new Set(data.foundCells));
      setHintCells(new Set(data.hintCells));
      setFirstHints(data.firstHints);
      setLastHints(data.lastHints);
      clock.current = data.elapsed * 1000;
      startRef.current = 0;
      setElapsed(data.elapsed);
      return true;
    } catch {
      protectSave.current = true;
      return false;
    }
  }, [backwards, diagonal, clearSelection]);

  useEffect(() => {
    if (!router.isReady || initialized.current) return;
    let active = true;
    const init = async () => {
      const requestedSeed = typeof seedQuery === 'string' && seedQuery ? seedQuery : undefined;
      const requestedWords = typeof wordsQuery === 'string'
        ? wordsQuery.split(/[,\s]+/).filter(Boolean).map(w => w.toUpperCase()) : [];
      if (loadGame(requestedSeed, requestedWords)) {
        initialized.current = true;
        return;
      }
      const daily = new Date().toISOString().slice(0, 10);
      const initialSeed = requestedSeed || (await getDailySeed?.().catch(() => daily)) || daily;
      if (!active) return;
      initialized.current = true;
      const preserve = protectSave.current;
      begin(initialSeed, requestedWords.length ? requestedWords : pickWords(initialSeed, 'random'),
        requestedWords.length ? 'custom' : 'random', backwards !== '0', diagonal !== '0');
      if (preserve) {
        protectSave.current = true;
        setNotice('Previous save unavailable. Start a new puzzle to enable saving.');
      }
    };
    void init();
    return () => { active = false; };
  }, [router.isReady, seedQuery, wordsQuery, backwards, diagonal, getDailySeed, begin, loadGame]);

  useEffect(() => {
    if (!grid.length || paused || finished) return;
    startRef.current = Date.now();
    const id = setInterval(() => setElapsed(elapsedNow()), 1000);
    return () => {
      if (startRef.current) clock.current += Date.now() - startRef.current;
      startRef.current = 0;
      clearInterval(id);
    };
  }, [grid, paused, finished]);

  useEffect(() => {
    if (!grid.length || protectSave.current) return;
    const save = () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
          seed, words, pack, allowBackwards, allowDiagonal, grid, placements,
          found: Array.from(found), foundCells: Array.from(foundCells), hintCells: Array.from(hintCells),
          firstHints, lastHints, elapsed: elapsedNow(),
        }));
      } catch {
        setNotice('Storage unavailable. Progress lasts until you close the game.');
      }
    };
    save();
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, [seed, words, pack, allowBackwards, allowDiagonal, grid, placements, found, foundCells, hintCells, firstHints, lastHints]);

  useEffect(() => {
    if (selection.length) {
      const letters = selection.map((p) => grid[p.row][p.col]).join('');
      setAnnounce(letters);
    }
  }, [selection, grid]);

  const handleMouseDown = (r: number, c: number) => {
    setSelecting(true);
    const s = { row: r, col: c };
    setStart(s);
    setSelection([s]);
  };

  const handleMouseEnter = (r: number, c: number) => {
    if (!selecting || !start) return;
    const path = computePath(start, { row: r, col: c });
    setSelection(path);
  };

  const finalizeSelection = (path = selection) => {
    clearSelection();
    if (!path.length || finished) return;
    const letters = path.map(p => grid[p.row][p.col]).join('');
    const reversed = letters.split('').reverse().join('');
    const match = words.find((w) => w === letters || w === reversed);
    setAnnounce(match ? `Found word ${match}` : letters);
    if (match && !found.has(match)) {
      const newFound = new Set(found);
      newFound.add(match);
      setFound(newFound);
      const newCells = new Set(foundCells);
      path.forEach((p) => newCells.add(key(p)));
      setFoundCells(newCells);
      const newHints = new Set(hintCells);
      path.forEach((p) => newHints.delete(key(p)));
      setHintCells(newHints);
      if (newFound.size === words.length) {
        const time = elapsedNow();
        setElapsed(time);
        try {
          const lb = JSON.parse(localStorage.getItem(LB_KEY) || '[]');
          lb.push({ seed, time });
          localStorage.setItem(LB_KEY, JSON.stringify(lb));
          const dayKey = `game:word_search:daily:${new Date().toISOString().split('T')[0]}`;
          localStorage.setItem(dayKey, JSON.stringify({ seed, time }));
        } catch {
          // ignore
        }
        logGameEnd('word_search');
      }
    }
  };

  const touchCell = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = (n: number) => Math.max(0, Math.min(GRID_SIZE - 1, Math.floor(n * GRID_SIZE)));
    return { row: index((event.clientY - box.top) / box.height), col: index((event.clientX - box.left) / box.width) };
  };

  const handleMouseUp = () => {
    if (selecting) finalizeSelection();
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    r: number,
    c: number,
  ) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const dr = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) return;
      if (e.shiftKey) {
        const s = start ?? { row: r, col: c };
        setStart(s);
        const path = computePath(s, { row: nr, col: nc });
        setSelection(path);
        setSelecting(true);
      } else {
        setStart(null);
        setSelection([]);
        setSelecting(false);
      }
      cellRefs.current[nr]?.[nc]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (selection.length) {
        e.preventDefault();
        finalizeSelection();
      }
    } else if (e.key === 'Escape') {
      setStart(null);
      setSelection([]);
      setSelecting(false);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Shift' && selecting) {
      finalizeSelection();
    }
  };

  const changePuzzle = (nextSeed: string, list: string[], nextPack: string, reverse = allowBackwards, diagonals = allowDiagonal) => {
    const nextWords = begin(nextSeed, list, nextPack, reverse, diagonals);
    if (!nextWords) return;
    void router.replace({
      pathname: router.pathname,
      query: { seed: nextSeed, words: nextWords.join(','), backwards: reverse ? '1' : '0', diagonal: diagonals ? '1' : '0' },
    }, undefined, { shallow: true, scroll: false }).catch(() => setNotice('Puzzle started. Use Copy Link for the new address.'));
  };

  const handleImport = (list: string[]) => {
    changePuzzle(Math.random().toString(36).slice(2), list, 'custom');
  };

  const copyLink = async () => {
    const params = new URLSearchParams({
      seed, words: words.join(','), backwards: allowBackwards ? '1' : '0', diagonal: allowDiagonal ? '1' : '0',
    });
    const url = window.location.origin + window.location.pathname + '?' + params.toString();
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Puzzle link copied.');
    } catch (error) {
      setNotice('Clipboard unavailable. Copy this link: ' + url);
      logGameError('word_search', String(error));
    }
  };

  const newPuzzle = () => {
    const next = Math.random().toString(36).slice(2);
    changePuzzle(next, pack === 'custom' ? words : pickWords(next, pack), pack);
  };

  const restart = () => changePuzzle(seed, words, pack);

  const exportLeaderboard = () => {
    let data: string;
    try {
      data = window.localStorage.getItem(LB_KEY) || '[]';
    } catch {
      setNotice('Leaderboard storage is not available.');
      return;
    }
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'word_search_leaderboard.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const importLeaderboard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const entries = z.array(z.object({ seed: z.string(), time: z.number().nonnegative() })).parse(JSON.parse(await file.text()));
      window.localStorage.setItem(LB_KEY, JSON.stringify(entries));
      setNotice('Leaderboard imported.');
    } catch {
      setNotice('Unable to import. Choose a saved leaderboard and enable local storage.');
    }
  };

  const useFirstHint = () => {
    if (firstHints <= 0) return;
    const remaining = placements.filter(
      (p) => !found.has(p.word) && !hintCells.has(key(p.positions[0]))
    );
    if (!remaining.length) return;
    const target = remaining[Math.floor(Math.random() * remaining.length)];
    const newHints = new Set(hintCells);
    newHints.add(key(target.positions[0]));
    setHintCells(newHints);
    setFirstHints(firstHints - 1);
  };

  const useLastHint = () => {
    if (lastHints <= 0) return;
    const remaining = placements.filter(
      (p) =>
        !found.has(p.word) &&
        !hintCells.has(key(p.positions[p.positions.length - 1]))
    );
    if (!remaining.length) return;
    const target = remaining[Math.floor(Math.random() * remaining.length)];
    const newHints = new Set(hintCells);
    newHints.add(key(target.positions[target.positions.length - 1]));
    setHintCells(newHints);
    setLastHints(lastHints - 1);
  };
  const progress = words.length ? found.size / words.length : 0;
  const radius = 16;
  const circumference = 2 * Math.PI * radius;

  if (!grid.length && error) {
    return <div className="p-4" role="alert">
      {error}
      <button type="button" className="ml-3 rounded bg-sky-700 px-3 py-2 text-white" onClick={newPuzzle}>New puzzle</button>
    </div>;
  }

  const baseCellClasses =
    'word-search-cell flex items-center justify-center border font-semibold tracking-wide cursor-pointer select-none transition-colors duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-kali-selection focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900';
  const defaultCellClasses = 'word-search-cell-default';
  const foundCellClasses = 'word-search-cell-found';
  const hintCellClasses = 'word-search-cell-hint';
  const selectionCellClasses = 'word-search-cell-selected';
  const selectionStrokeColor: string = highContrast ? '#facc15' : 'var(--color-selection, #fbbf24)';

  return (
    <div className="search h-full w-full overflow-auto select-none">
      <div className="layout">
      <div aria-live="polite" role="status" className="sr-only">
        {announce}
      </div>
      <div className="controls flex flex-wrap gap-2 print:hidden items-center">
        <svg viewBox="0 0 36 36" className="w-10 h-10">
          <circle
            className="text-gray-300"
            stroke="currentColor"
            strokeWidth="4"
            fill="transparent"
            r={radius}
            cx="18"
            cy="18"
          />
          <circle
            className="text-green-500"
            stroke="currentColor"
            strokeWidth="4"
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - progress * circumference}
            strokeLinecap="round"
            r={radius}
            cx="18"
            cy="18"
            style={{ transition: 'stroke-dashoffset 0.5s' }}
          />
          <text x="18" y="20.5" textAnchor="middle" className="text-xs">{`${found.size}/${words.length}`}</text>
        </svg>
        <span className="text-sm">Time: {elapsed}s</span>
        <select
          value={pack}
          onChange={e => {
            const next = e.target.value;
            if (next === 'custom') {
              setPack(next);
              setNotice('Choose Import List to use your own words.');
            } else changePuzzle(seed, pickWords(seed, next), next);
          }}
          className="px-2 py-1 border rounded"
          aria-label="Word list pack"
        >
          <option value="random">Random</option>
          <option value="custom">Custom</option>
          {Object.keys(PUZZLE_PACKS).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <label htmlFor="word-search-backwards" className="flex items-center space-x-1">
          <input
            id="word-search-backwards"
            type="checkbox"
            checked={allowBackwards}
            onChange={e => changePuzzle(seed, words, pack, e.target.checked)}
            aria-label="Allow backwards words"
          />
          <span className="text-sm">Backwards</span>
        </label>
        <label htmlFor="word-search-diagonal" className="flex items-center space-x-1">
          <input
            id="word-search-diagonal"
            type="checkbox"
            checked={allowDiagonal}
            onChange={e => changePuzzle(seed, words, pack, allowBackwards, e.target.checked)}
            aria-label="Allow diagonal words"
          />
          <span className="text-sm">Diagonal</span>
        </label>
        <button type="button" onClick={newPuzzle} className="px-2 py-1 bg-blue-700 text-white rounded">
          New
        </button>
        <button type="button" onClick={copyLink} className="px-2 py-1 bg-green-700 text-white rounded">
          Copy Link
        </button>
        <ListImport onImport={handleImport} />
        <button type="button" onClick={() => window.print()} className="px-2 py-1 bg-gray-700 text-white rounded">
          Print
        </button>
        <button type="button" onClick={() => setNotice(loadGame() ? 'Progress restored.' : 'No saved puzzle available.')} className="px-2 py-1 bg-indigo-700 text-white rounded">
          Load
        </button>
        <button type="button" onClick={restart} className="px-2 py-1 bg-red-700 text-white rounded">
          Restart
        </button>
        <button type="button" onClick={exportLeaderboard} className="px-2 py-1 bg-yellow-700 text-white rounded">
          Export LB
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-2 py-1 bg-purple-700 text-white rounded"
        >
          Import LB
        </button>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          onChange={importLeaderboard}
          aria-label="Import leaderboard file"
        />
        <button
          type="button"
          onClick={useFirstHint}
          disabled={firstHints <= 0}
          className="px-2 py-1 bg-teal-700 text-white rounded disabled:opacity-50"
        >
          First Hint ({firstHints})
        </button>
        <button
          type="button"
          onClick={useLastHint}
          disabled={lastHints <= 0}
          className="px-2 py-1 bg-teal-700 text-white rounded disabled:opacity-50"
        >
          Last Hint ({lastHints})
        </button>
        <label htmlFor="word-search-quality" className="flex items-center space-x-1">
          <span className="text-sm">Quality</span>
          <input
            id="word-search-quality"
            type="range"
            min="0.5"
            max="1"
            step="0.1"
            value={quality}
            onChange={(e) => setQuality(parseFloat(e.target.value))}
            aria-label="Grid scale quality"
          />
        </label>
        <label htmlFor="word-search-high-contrast" className="flex items-center space-x-1">
          <input
            id="word-search-high-contrast"
            type="checkbox"
            checked={highContrast}
            onChange={(e) => setHighContrast(e.target.checked)}
            aria-label="Enable high contrast letters"
          />
          <span className="text-sm">High Contrast Letters</span>
        </label>
      </div>
      <div
        className="field relative"
        style={{ width: Math.min(100, Math.max(50, quality * 100)) + '%' }}
        onMouseLeave={handleMouseUp}
      >
        <div
          style={{
            gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0,1fr))`,
            gridTemplateRows: `repeat(${GRID_SIZE}, minmax(0,1fr))`,
          }}
          className={`grid w-full h-full overflow-hidden rounded-lg border border-slate-300 bg-white/80 shadow-sm dark:border-slate-700 dark:bg-slate-900/60 ${highContrast ? 'contrast-200' : ''}`}
          role="grid"
          aria-label="Word search grid"
          onPointerDown={event => {
            if (event.pointerType === 'mouse' || !event.isPrimary) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            const point = touchCell(event);
            drag.current = point;
            handleMouseDown(point.row, point.col);
          }}
          onPointerMove={event => {
            if (drag.current && event.isPrimary) setSelection(computePath(drag.current, touchCell(event)));
          }}
          onPointerUp={event => {
            if (drag.current && event.isPrimary) finalizeSelection(computePath(drag.current, touchCell(event)));
          }}
          onPointerCancel={clearSelection}
        >
          {grid.map((row, r) =>
            row.map((letter, c) => {
              const posKey = key({ row: r, col: c });
              const isSelected = selection.some((p) => p.row === r && p.col === c);
              const isFound = foundCells.has(posKey);
              const isHint = hintCells.has(posKey);
              const stateClasses = isFound
                ? foundCellClasses
                : isSelected
                ? selectionCellClasses
                : isHint
                ? hintCellClasses
                : defaultCellClasses;
              return (
                <div
                  key={posKey}
                  onMouseDown={() => handleMouseDown(r, c)}
                  onMouseEnter={() => handleMouseEnter(r, c)}
                  onMouseUp={handleMouseUp}
                  ref={(el) => {
                    if (!cellRefs.current[r]) cellRefs.current[r] = [];
                    cellRefs.current[r][c] = el;
                  }}
                  tabIndex={focus === r * GRID_SIZE + c ? 0 : -1}
                  onFocus={() => setFocus(r * GRID_SIZE + c)}
                  role="gridcell"
                  aria-selected={isSelected}
                  onKeyDown={(e) => handleKeyDown(e, r, c)}
                  onKeyUp={handleKeyUp}
                  className={`${baseCellClasses} ${stateClasses}`}
                  aria-label={`row ${r + 1} column ${c + 1} letter ${letter}${isFound ? ' found' : ''}`}
                >
                  {letter}
                </div>
              );
            })
          )}
        </div>
        {selection.length > 1 && (
          <svg
            className="absolute top-0 left-0 pointer-events-none"
            viewBox={`0 0 ${GRID_SIZE * CELL_SIZE} ${GRID_SIZE * CELL_SIZE}`}
            width="100%"
            height="100%"
          >
            <polyline
              className="word-search-selection-line"
              points={selection
                .map((p) => `${p.col * CELL_SIZE + CELL_SIZE / 2},${p.row * CELL_SIZE + CELL_SIZE / 2}`)
                .join(' ')}
              stroke={selectionStrokeColor}
              strokeWidth={CELL_SIZE - 4}
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        )}
      </div>
      <div className="clues">
        <p className="mb-2 text-sm text-cyan-100" role="status">
          {finished ? 'All words found in ' + elapsed + 's!' : 'Drag along each word, or hold Shift and use the arrows.'}
        </p>
        {error && <p role="alert">{error}</p>}
        {notice && <p className="select-text break-all text-sm text-amber-200">{notice}</p>}
        <ul className="flex flex-wrap gap-1 list-none p-0">
        {words.map((w) => (
          <li
            key={w}
            className={`word-search-clue${found.has(w) ? ' word-search-clue-found word-found' : ''}`}
          >
            {w}
          </li>
        ))}
        </ul>
      </div>
      </div>
      <style jsx>{`
        .search { container: search-page / size; background: radial-gradient(ellipse at top left, #173650, #0a192a 70%); }
        .layout { display: grid; grid-template-columns: minmax(0,500px); justify-content: center; padding: 10px; gap: 10px; }
        .field { aspect-ratio: 1; justify-self: center; align-self: start; grid-row: 1; container-type: inline-size; touch-action: none; }
        .clues { grid-row: 2; min-width: 0; }
        .field [role=grid] { gap: 2px; background: transparent; border: 0; }
        .field [role=gridcell] { font: 650 clamp(10px, 4.25cqw, 24px) system-ui; line-height: 1;
          min-height: 0; min-width: 0; border-radius: 16%; border-color: #355574; }
        .field .word-search-cell-default { background: linear-gradient(#284561,#20384f); color: #eff6ff; }
        .field .word-search-cell-selected { background: #8cdcff; color: #0b1b30; }
        .field .word-search-cell-found { background: #075754; color: #c1ffeb; }
        .field .word-search-cell-hint { background: #ffdb7e; color: #211b06; }
        .field [role=gridcell]:focus-visible { outline: 2px solid white; outline-offset: -2px; }
        .clues li { color: #eff6ff; background: #213951; border-color: #355574; padding: 4px 7px; border-radius: 7px; }
        .clues .word-found { background: #075754; color: #bdffed; text-decoration: line-through; }
        .controls { align-content: start; min-width: 0; }
        .controls svg text { fill: white; }
        .controls :global(button), .controls select { background: #223e59; border: 1px solid #385778; border-radius: 7px;
          color: white; min-height: 32px; padding: 5px 9px; font-size: 14px; }
        .controls button:first-of-type { background: #7eddcb; color: #062b2c; font-weight: 700; }
        .controls :global(button:hover) { filter: brightness(1.2); }
        @container search-page (min-width: 610px) {
          .layout { grid-template-columns: minmax(244px,min(52cqw,100cqh - 20px,600px)) minmax(270px,450px);
            grid-template-rows: auto 1fr; gap: 12px; }
          .field { grid-area: 1/1/3/2; position: sticky; top: 10px; }
          .clues { grid-area: 1/2; }
          .controls { grid-area: 2/2; }
        }
        @media print {
          .search { container: none; overflow: visible; height: auto; }
          .field [role=gridcell], .clues li, .clues p { color: black; background: white; }
        }
      `}</style>
    </div>
  );
};

interface WordSearchProps {
  getDailySeed?: () => Promise<string>;
}

const WordSearch: React.FC<WordSearchProps> = ({ getDailySeed }) => {
  const [paused, setPaused] = useState(false);
  return (
    <SettingsProvider>
      <GameLayout gameId="word_search" onPauseChange={setPaused}>
        <WordSearchInner getDailySeed={getDailySeed} paused={paused} />
      </GameLayout>
    </SettingsProvider>
  );
};

export default WordSearch;
