import { useEffect, useCallback, useState, useRef, useMemo } from 'react';
import usePersistentState from '../../hooks/usePersistentState';
import useOPFS from '../../hooks/useOPFSJson';
import GameLayout, { useInputRecorder } from './GameLayout';
import { findHint, scoreMoves } from '../../apps/games/_2048/ai';
import { GAME_INSTRUCTIONS } from './HelpOverlay';
import useInputMapping from './Games/common/input-remap/useInputMapping';
import useGameControls from './useGameControls';
import { vibrate } from './Games/common/haptics';
import {
  random,
  reset as resetRng,
  serialize as serializeRng,
  deserialize as deserializeRng,
} from '../../apps/games/rng';
import { useSettings } from '../../hooks/useSettings';
import GameShell from '../games/GameShell';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import { consumeGameKey, shouldHandleGameKey, shortGameKey } from '../../utils/gameInput';

// Basic 2048 game logic with tile merging mechanics.

const SIZE = 4;
const UNDO_LIMIT = 5;

// seeded RNG so tests can be deterministic
export const setSeed = (seed) => resetRng(seed);

const cloneBoard = (b) => b.map((row) => [...row]);

const initBoard = (hard = false) => {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  addRandomTile(board, hard);
  addRandomTile(board, hard);
  return board;
};

const addRandomTile = (board, hard, count = 1) => {
  const added = [];
  for (let i = 0; i < count; i++) {
    const empty = [];
    board.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (cell === 0) empty.push([r, c]);
      }),
    );
    if (empty.length === 0) return added;
    const choiceIndex = Math.floor(random() * empty.length);
    const [r, c] = empty[choiceIndex];
    board[r][c] = hard ? 4 : random() < 0.9 ? 2 : 4;
    added.push(`${r}-${c}`);
  }
  return added;
};

const slide = (row) => {
  const arr = row.filter((n) => n !== 0);
  let merged = false;
  let score = 0;
  const mergedPositions = [];
  const newRow = [];
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === arr[i + 1]) {
      const val = arr[i] * 2;
      newRow.push(val);
      score += val;
      merged = true;
      mergedPositions.push(newRow.length - 1);
      i++;
    } else {
      newRow.push(arr[i]);
    }
  }
  while (newRow.length < SIZE) newRow.push(0);
  return { row: newRow, merged, score, mergedPositions };
};

const transpose = (board) => board[0].map((_, c) => board.map((row) => row[c]));

const flip = (board) => board.map((row) => [...row].reverse());

const moveLeft = (board) => {
  let merged = false;
  let score = 0;
  const mergedCells = [];
  const newBoard = board.map((row, r) => {
    const res = slide(row);
    if (res.merged) merged = true;
    score += res.score;
    res.mergedPositions.forEach((c) => mergedCells.push(`${r}-${c}`));
    return res.row;
  });
  return { board: newBoard, merged, score, mergedCells };
};
const moveRight = (board) => {
  const flipped = flip(board);
  const moved = moveLeft(flipped);
  const mergedCells = moved.mergedCells.map((key) => {
    const [r, c] = key.split('-').map(Number);
    return `${r}-${SIZE - 1 - c}`;
  });
  return {
    board: flip(moved.board),
    merged: moved.merged,
    score: moved.score,
    mergedCells,
  };
};
const moveUp = (board) => {
  const transposed = transpose(board);
  const moved = moveLeft(transposed);
  const mergedCells = moved.mergedCells.map((key) => {
    const [r, c] = key.split('-').map(Number);
    return `${c}-${r}`;
  });
  return {
    board: transpose(moved.board),
    merged: moved.merged,
    score: moved.score,
    mergedCells,
  };
};
const moveDown = (board) => {
  const transposed = transpose(board);
  const moved = moveRight(transposed);
  const mergedCells = moved.mergedCells.map((key) => {
    const [r, c] = key.split('-').map(Number);
    return `${c}-${r}`;
  });
  return {
    board: transpose(moved.board),
    merged: moved.merged,
    score: moved.score,
    mergedCells,
  };
};

export const describeMerge = (board, direction) => {
  const move = { ArrowUp: moveUp, ArrowDown: moveDown, ArrowLeft: moveLeft, ArrowRight: moveRight }[direction];
  if (!move) return '';
  const result = move(board);
  if (!result.score) return 'Slide only · +0 points';
  const merges = result.mergedCells.map((key) => {
    const [row, col] = key.split('-');
    const tile = result.board[row][col];
    return `${tile / 2} + ${tile / 2} → ${tile}`;
  });
  return `${merges.join(', ')} · +${result.score} points`;
};

const boardsEqual = (a, b) =>
  a.every((row, r) => row.every((cell, c) => cell === b[r][c]));

const checkWin = (board) => board.some((row) => row.some((cell) => cell >= 2048));

const hasMoves = (board) => {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) return true;
      if (c < SIZE - 1 && board[r][c] === board[r][c + 1]) return true;
      if (r < SIZE - 1 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
};

const tileColors = {
  2: 'bg-gradient-to-br from-amber-100 via-amber-200 to-amber-300 text-slate-900',
  4: 'bg-gradient-to-br from-amber-200 via-amber-300 to-amber-400 text-slate-900',
  8: 'bg-gradient-to-br from-orange-300 via-orange-400 to-orange-500 text-white',
  16: 'bg-gradient-to-br from-orange-400 via-orange-500 to-orange-600 text-white',
  32: 'bg-gradient-to-br from-rose-400 via-rose-500 to-rose-600 text-white',
  64: 'bg-gradient-to-br from-rose-500 via-rose-600 to-rose-700 text-white',
  128: 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-900',
  256: 'bg-gradient-to-br from-lime-300 via-lime-400 to-lime-500 text-slate-900',
  512: 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-emerald-600 text-white',
  1024: 'bg-gradient-to-br from-teal-500 via-teal-600 to-teal-700 text-white',
  2048: 'bg-gradient-to-br from-cyan-500 via-blue-500 to-indigo-600 text-white',
};

const colorBlindColors = {
  2: 'bg-gradient-to-br from-sky-200 via-sky-300 to-sky-400 text-slate-900',
  4: 'bg-gradient-to-br from-sky-300 via-sky-400 to-sky-500 text-slate-900',
  8: 'bg-gradient-to-br from-indigo-300 via-indigo-400 to-indigo-500 text-white',
  16: 'bg-gradient-to-br from-indigo-400 via-indigo-500 to-indigo-600 text-white',
  32: 'bg-gradient-to-br from-violet-400 via-violet-500 to-violet-600 text-white',
  64: 'bg-gradient-to-br from-purple-500 via-purple-600 to-purple-700 text-white',
  128: 'bg-gradient-to-br from-green-300 via-green-400 to-green-500 text-slate-900',
  256: 'bg-gradient-to-br from-green-400 via-green-500 to-green-600 text-white',
  512: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-700 text-white',
  1024: 'bg-gradient-to-br from-yellow-400 via-yellow-500 to-yellow-600 text-slate-900',
  2048: 'bg-gradient-to-br from-yellow-500 via-amber-500 to-orange-500 text-slate-900',
};

const neonColors = {
  2: 'bg-gradient-to-br from-pink-400 via-pink-500 to-pink-600 text-white',
  4: 'bg-gradient-to-br from-fuchsia-400 via-fuchsia-500 to-fuchsia-600 text-white',
  8: 'bg-gradient-to-br from-purple-500 via-purple-600 to-purple-700 text-white',
  16: 'bg-gradient-to-br from-indigo-500 via-indigo-600 to-indigo-700 text-white',
  32: 'bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 text-white',
  64: 'bg-gradient-to-br from-cyan-500 via-cyan-600 to-cyan-700 text-white',
  128: 'bg-gradient-to-br from-teal-500 via-teal-600 to-teal-700 text-white',
  256: 'bg-gradient-to-br from-lime-400 via-lime-500 to-lime-600 text-slate-900',
  512: 'bg-gradient-to-br from-yellow-400 via-yellow-500 to-yellow-600 text-slate-900',
  1024: 'bg-gradient-to-br from-orange-500 via-orange-600 to-orange-700 text-white',
  2048: 'bg-gradient-to-br from-rose-500 via-rose-600 to-red-600 text-white',
};

const SKINS = {
  classic: tileColors,
  colorblind: colorBlindColors,
  neon: neonColors,
};

const MILESTONES = [256, 512, 1024, 2048, 4096];

const validateHistory = (value) =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      typeof entry.score === 'number' &&
      typeof entry.bestTile === 'number' &&
      typeof entry.moves === 'number' &&
      typeof entry.date === 'string',
  );

const tileSymbols = {
  2: '●',
  4: '■',
  8: '▲',
  16: '◆',
  32: '✚',
  64: '★',
  128: '⬟',
  256: '⬢',
  512: '⬣',
  1024: '⬡',
  2048: '✦',
};

const shareTileEmojis = {
  0: '⬛',
  2: '🟫',
  4: '🟧',
  8: '🟥',
  16: '🟪',
  32: '🟦',
  64: '🟩',
  128: '🟨',
  256: '⬜',
  512: '⭐',
  1024: '🌟',
  2048: '💎',
};

const getShareEmojiForTile = (value) => {
  if (!value) return shareTileEmojis[0];
  return shareTileEmojis[value] || '🔥';
};

const validateBoard = (b) =>
  Array.isArray(b) &&
  b.length === SIZE &&
  b.every(
    (row) => Array.isArray(row) && row.length === SIZE && row.every(
      n => n === 0 || (Number.isSafeInteger(n) && n >= 2 && Number.isInteger(Math.log2(n))),
    ),
  ) && b.some(row => row.some(Boolean));

const Game2048 = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const isTouch = useIsTouchDevice();
  const [directions] = useInputMapping('2048', GAME_INSTRUCTIONS['2048'].actions);
  const boardRef = useRef(null);
  const celebrationRef = useRef(null);
  const [demoSpeed, setDemoSpeed] = useState(1);
  const [feedbackMuted, setFeedbackMuted] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [replayFrame, setReplayFrame] = useState(null);
  const [seed, setSeedState] = usePersistentState('2048-seed', '', (v) => typeof v === 'string');
  const [board, setBoard] = usePersistentState('2048-board', initBoard, validateBoard);
  const [won, setWon] = usePersistentState('2048-won', false, (v) => typeof v === 'boolean');
  const [lost, setLost] = usePersistentState('2048-lost', false, (v) => typeof v === 'boolean');
  const [history, setHistory] = useState([]);
  const [moves, setMoves] = usePersistentState('2048-moves', 0, (v) => Number.isSafeInteger(v) && v >= 0);
  const [rngState, setRngState] = usePersistentState('2048-rng', '', (v) => typeof v === 'string');
  const [hardMode, setHardMode] = usePersistentState('2048-hard', false, (v) => typeof v === 'boolean');
  const [skin, setSkin] = usePersistentState('2048-skin', 'classic', (v) => typeof v === 'string' && Object.hasOwn(SKINS, v));
  const [animCells, setAnimCells] = useState(new Set());
  const [mergeCells, setMergeCells] = useState(new Set());
  const [score, setScore] = usePersistentState(
    '2048-score',
    0,
    (v) => typeof v === 'number',
  );
  const [highScore, setHighScore] = usePersistentState(
    '2048-best-score',
    0,
    (v) => typeof v === 'number',
  );
  const [scoreHistory, setScoreHistory] = usePersistentState(
    '2048-history',
    [],
    validateHistory,
  );
  const [scorePop, setScorePop] = useState(false);
  const [combo, setCombo] = useState(0);
  const [hint, setHint] = useState(null);
  const [demo, setDemo] = useState(false);
  const [coach, setCoach] = usePersistentState('2048-coach', false, (v) => typeof v === 'boolean');
  const [moveScores, setMoveScores] = useState(null);
  const [bestMap, setBestMap, bestReady] = useOPFS('2048-best.json', null);
  const [dailyRecord, setDailyRecord] = usePersistentState(
    '2048-daily-record', null,
    (v) => typeof v?.day === 'string' && Number.isSafeInteger(v.tile) && v.tile > 0,
  );
  const [undosLeft, setUndosLeft] = useState(UNDO_LIMIT);
  const [glowCells, setGlowCells] = useState(new Set());
  const [milestoneValue, setMilestoneValue] = useState(0);
  const [paused, setPaused] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');
  // The board, seed and RNG restore together from local storage on mount.
  // The independent score file may resolve much later or remain unavailable.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [initializedDay, setInitializedDay] = useState(null);
  const today = typeof window !== 'undefined' ? new Date().toISOString().slice(0, 10) : '';
  const boardReady = initializedDay === today && seed === today;
  const moveLock = useRef(false);
  const revision = useRef(0);
  const lastMoveAt = useRef(0);
  const disposeConfetti = useRef(null);
  const [fallbackAI, setFallbackAI] = useState(false);
  const workerRef = useRef(null);
  const { highContrast } = useSettings();
  const recorder = useInputRecorder({ restoreRng: false, snapshotPlayback: true });
  const { record, registerReplay, replaying, clear } = recorder;
  const suspended = !boardReady || paused || overlayOpen || !isFocused || replaying;
  const outcomeLoggedRef = useRef(false);
  useEffect(() => () => disposeConfetti.current?.(), []);
  useEffect(() => {
    if (suspended) disposeConfetti.current?.();
  }, [suspended]);
  const triggerConfetti = useCallback(() => {
    const host = celebrationRef.current;
    if (!host || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    disposeConfetti.current?.();
    const confettiContainer = document.createElement('div');
    confettiContainer.dataset.boardCelebration = '';
    confettiContainer.className = 'absolute inset-0 overflow-hidden';
    host.appendChild(confettiContainer);

    const colors = ['#FFC107', '#8BC34A', '#03A9F4', '#E91E63'];
    const count = 36;
    const duration = 1350;
    const maxDelay = 220;
    const pieces = [];

    for (let i = 0; i < count; i += 1) {
      const confetto = document.createElement('div');
      const size = 4 + Math.random() * 4;
      const delay = Math.random() * maxDelay;
      confetto.style.position = 'absolute';
      confetto.style.width = `${size}px`;
      confetto.style.height = `${size}px`;
      confetto.style.backgroundColor = colors[i % colors.length];
      confetto.style.top = '0px';
      confetto.style.left = `${Math.random() * 100}%`;
      confetto.style.opacity = '1';
      confetto.style.borderRadius = '2px';
      confetto.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      confetto.style.transition = `transform ${duration}ms ease-out, opacity ${duration}ms ease-out`;
      confetto.style.transitionDelay = `${delay}ms`;
      confettiContainer.appendChild(confetto);
      pieces.push(confetto);
    }

    const frame = requestAnimationFrame(() => {
      const { width, height } = host.getBoundingClientRect();
      pieces.forEach((element) => {
        const drift = (Math.random() - 0.5) * width * 0.5;
        const rotation = Math.random() * 720;
        element.style.transform = `translate3d(${drift}px, ${height + 8}px, 0) rotate(${rotation}deg)`;
        element.style.opacity = '0';
      });
    });

    const timer = setTimeout(() => disposeConfetti.current?.(), duration + maxDelay + 200);
    disposeConfetti.current = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      confettiContainer.remove();
      disposeConfetti.current = null;
    };
  }, []);

  const highestTile = useMemo(() => Math.max(...board.flat()), [board]);

  useEffect(() => {
    if (!animCells.size) return;
    const timer = setTimeout(() => setAnimCells(new Set()), 200);
    return () => clearTimeout(timer);
  }, [animCells]);

  useEffect(() => {
    if (!mergeCells.size) return;
    const timer = setTimeout(() => setMergeCells(new Set()), 400);
    return () => clearTimeout(timer);
  }, [mergeCells]);

  useEffect(() => {
    if (!scorePop) return;
    const timer = setTimeout(() => setScorePop(false), 300);
    return () => clearTimeout(timer);
  }, [scorePop]);

  useEffect(() => {
    if (!glowCells.size) return;
    const timer = setTimeout(() => setGlowCells(new Set()), 900);
    return () => clearTimeout(timer);
  }, [glowCells]);

  useEffect(() => {
    if (moveLock.current && animCells.size === 0 && mergeCells.size === 0) {
      moveLock.current = false;
    }
  }, [animCells, mergeCells]);

  useEffect(() => {
    try {
      const worker = new Worker(new URL('./2048.worker.js', import.meta.url));
      workerRef.current = worker;
      worker.onerror = () => setFallbackAI(true);
      worker.onmessage = (e) => {
        const { type, move, scores, revision: response } = e.data;
        if (response !== revision.current) return;
        if (type === 'hint') setHint(move);
        else if (type === 'score') setMoveScores(scores);
      };
      return () => worker.terminate();
    } catch {
      setFallbackAI(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || initializedDay === today) return;
    setInitializedDay(today);
    resetRng(today);
    if (seed !== today) {
      clear();
      setSeedState(today);
      setBoard(initBoard(hardMode));
      setRngState(serializeRng());
      setHistory([]);
      setMoves(0);
      setWon(false);
      setLost(false);
      setAnimCells(new Set());
      setMergeCells(new Set());
      setScore(0);
      setUndosLeft(UNDO_LIMIT);
      setGlowCells(new Set());
      setMilestoneValue(0);
      setCombo(0);
      setPaused(false);
      outcomeLoggedRef.current = false;
    } else {
      outcomeLoggedRef.current = won || lost;
      if (rngState) {
        try {
          const saved = JSON.parse(rngState);
          if (Array.isArray(saved?.S) && saved.S.length === 256) deserializeRng(rngState);
        } catch {
          // Older or damaged saves can still resume their board using the daily seed.
        }
      }
    }
  }, [hydrated, initializedDay, seed, today, hardMode, setSeedState, setBoard, setMoves, setWon, setLost, setScore,
    rngState, setRngState, won, lost, clear]);

  useEffect(() => {
    if (fallbackAI) {
      setHint(findHint(board));
      setMoveScores(coach ? scoreMoves(board) : null);
      return;
    }
    if (!workerRef.current) return;
    revision.current += 1;
    setHint(null);
    setMoveScores(null);
    workerRef.current.postMessage({ type: 'hint', board, revision: revision.current });
    if (coach) workerRef.current.postMessage({ type: 'score', board, revision: revision.current });
  }, [board, coach, fallbackAI]);

  const fileRecord = Number(bestMap?.[today]) || 0;
  const localRecord = dailyRecord?.day === today ? dailyRecord.tile : 0;
  const best = Math.max(fileRecord, localRecord, boardReady ? highestTile : 0);

  useEffect(() => {
    if (boardReady && best > localRecord) setDailyRecord({ day: today, tile: best });
  }, [boardReady, best, localRecord, today, setDailyRecord]);

  useEffect(() => {
    if (!boardReady || !bestReady || best <= fileRecord) return;
    if (bestMap && typeof bestMap === 'object' && !Array.isArray(bestMap)) {
      setBestMap({ ...bestMap, [today]: best });
      return;
    }
    // A failed read and a missing file share the same OPFS fallback. Create
    // only on a confirmed miss so a blocked or malformed file stays intact.
    let active = true;
    const createIfMissing = async () => {
      try {
        const root = await navigator.storage?.getDirectory?.();
        await root?.getFileHandle('2048-best.json');
      } catch (error) {
        if (active && error?.name === 'NotFoundError') setBestMap({ [today]: best });
      }
    };
    void createIfMissing();
    return () => { active = false; };
  }, [boardReady, bestReady, bestMap, best, fileRecord, today, setBestMap]);

  useEffect(() => {
    if (!won && !lost) {
      outcomeLoggedRef.current = false;
    }
  }, [won, lost]);

  useEffect(() => {
    if (boardReady && (won || lost) && !outcomeLoggedRef.current) {
      outcomeLoggedRef.current = true;
      const entry = {
        score,
        bestTile: highestTile,
        moves,
        date: new Date().toISOString(),
      };
      setScoreHistory((prev) =>
        [...prev, entry]
          .sort((a, b) => b.score - a.score)
          .slice(0, 5),
      );
    }
  }, [boardReady, won, lost, score, highestTile, moves, setScoreHistory]);

  const handleDirection = useCallback(
    ({ x, y }) => {
      if (won || lost || moveLock.current || suspended) return;
      let result;
      if (x === -1) result = moveLeft(board);
      else if (x === 1) result = moveRight(board);
      else if (y === -1) result = moveUp(board);
      else if (y === 1) result = moveDown(board);
      else return;
      const { board: moved, merged, score: gained, mergedCells } = result;
      if (boardsEqual(board, moved)) {
        if (!hasMoves(board)) setLost(true);
        return;
      }
      moveLock.current = true;
      lastMoveAt.current = performance.now();
      // Snapshot the pre-move state. Watching a replay must never change a saved run.
      record({ board, score, moves, combo, highestTile });
      const rngBefore = serializeRng();
      const added = addRandomTile(moved, hardMode, hardMode ? 2 : 1);
      setHistory((h) => [
        ...h.slice(1 - UNDO_LIMIT),
        { board, score, moves, combo, milestoneValue, rng: rngBefore },
      ]);
      setRngState(serializeRng());
      setAnimCells(new Set(added));
      setMergeCells(new Set(mergedCells));
      if (gained > 0) {
        const newScore = score + gained;
        setScore(newScore);
        setScorePop(true);
        if (newScore > highScore) {
          setHighScore(newScore);
          triggerConfetti();
        }
      }
      setBoard(cloneBoard(moved));
      setMoves((m) => m + 1);
      const hi = Math.max(...moved.flat());
      if (MILESTONES.includes(hi) && hi > milestoneValue) {
        const highlight = new Set();
        moved.forEach((row, r) =>
          row.forEach((val, c) => {
            if (val === hi) highlight.add(`${r}-${c}`);
          }),
        );
        setGlowCells(highlight);
        setMilestoneValue(hi);
      }
      if (merged && !feedbackMuted) vibrate(50);
      if (mergedCells.length > 1) {
        setCombo((c) => c + 1);
        triggerConfetti();
      } else {
        setCombo(0);
      }
      if (!checkWin(board) && checkWin(moved)) {
        setWon(true);
        setDemo(false);
      } else if (!hasMoves(moved)) {
        setLost(true);
        setDemo(false);
      }
    },
    [
      board,
      won,
      lost,
      hardMode,
      suspended,
      score,
      moves,
      setBoard,
      setLost,
      setWon,
      setScore,
      highScore,
      setHighScore,
      setRngState,
      setMoves,
      combo,
      highestTile,
      record,
      milestoneValue,
      setGlowCells,
      setMilestoneValue,
      triggerConfetti,
      feedbackMuted,
    ],
  );

  const handlePlayerDirection = useCallback((direction) => {
    setDemo(false);
    handleDirection(direction);
  }, [handleDirection]);

  useGameControls(handlePlayerDirection, '2048', {
    preventDefault: true,
    isFocused,
    enabled: !suspended,
    targetRef: boardRef,
  });

  const animating = animCells.size > 0 || mergeCells.size > 0;
  useEffect(() => {
    // A fast demo can request the next move while a merge still holds the
    // input lock. Schedule only when the board is ready so the run continues.
    if (!demo || !hint || suspended || lost || won || animating) return;
    const dirMap = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const remaining = 400 / demoSpeed - (performance.now() - lastMoveAt.current);
    const id = setTimeout(() => handleDirection(dirMap[hint]), Math.max(0, remaining));
    return () => clearTimeout(id);
  }, [demo, demoSpeed, hint, handleDirection, suspended, lost, won, animating]);

  const reset = useCallback(() => {
    if (suspended) return;
    disposeConfetti.current?.();
    clear();
    setDemo(false);
    resetRng(seed || today);
    setBoard(initBoard(hardMode));
    setRngState(serializeRng());
    setHistory([]);
    setMoves(0);
    setWon(false);
    setLost(false);
    setAnimCells(new Set());
    setMergeCells(new Set());
    setScore(0);
    setUndosLeft(UNDO_LIMIT);
    setGlowCells(new Set());
    setMilestoneValue(0);
    setCombo(0);
    setPaused(false);
    outcomeLoggedRef.current = false;
  }, [
    hardMode,
    suspended,
    clear,
    setRngState,
    seed,
    today,
    setBoard,
    setHistory,
    setMoves,
    setWon,
    setLost,
    setAnimCells,
    setMergeCells,
    setScore,
    setUndosLeft,
    setGlowCells,
    setMilestoneValue,
    setCombo,
    setPaused,
  ]);

  useEffect(() => {
    registerReplay((frame) => {
      setDemo(false);
      setReplayFrame(frame);
    });
  }, [registerReplay]);

  const undo = useCallback(() => {
    if (suspended || !history.length || undosLeft === 0) return;
    clear();
    disposeConfetti.current?.();
    setDemo(false);
    const prev = history[history.length - 1];
    deserializeRng(prev.rng);
    setRngState(prev.rng);
    setBoard(cloneBoard(prev.board));
    setScore(prev.score);
    setMoves(prev.moves);
    setWon(false);
    setLost(!hasMoves(prev.board));
    setAnimCells(new Set());
    setMergeCells(new Set());
    setHistory((h) => h.slice(0, -1));
    setUndosLeft((u) => u - 1);
    setGlowCells(new Set());
    setMilestoneValue(prev.milestoneValue);
    setCombo(prev.combo);
    setPaused(false);
  }, [
    history,
    suspended,
    clear,
    setRngState,
    undosLeft,
    setBoard,
    setScore,
    setMoves,
    setWon,
    setLost,
    setAnimCells,
    setMergeCells,
    setHistory,
    setUndosLeft,
    setGlowCells,
    setMilestoneValue,
    setCombo,
    setPaused,
  ]);

  useEffect(() => {
    if (!shareFeedback) return;
    const timeout = setTimeout(() => setShareFeedback(''), 1800);
    return () => clearTimeout(timeout);
  }, [shareFeedback]);

  const copyShareText = useCallback(async (fullText) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
        return true;
      }
    } catch {
      // Ignore and try textarea fallback.
    }

    if (typeof document === 'undefined') return false;

    const textarea = document.createElement('textarea');
    try {
      textarea.value = fullText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      textarea.remove();
    }
  }, []);

  const shareRun = useCallback(async () => {
    const runSeed = seed || today;
    const summary = `Score: ${score} | Moves: ${moves} | Best: ${highestTile}${hardMode ? ' | Hard mode' : ''}`;
    const outcome = won ? 'Outcome: Won' : lost ? 'Outcome: Lost' : '';
    const boardRows = board.map((row) => row.map((cell) => getShareEmojiForTile(cell)).join(''));
    const lines = [`2048 Daily ${runSeed}`, summary];
    if (outcome) lines.push(outcome);
    lines.push(...boardRows);
    const fullText = lines.join('\n');
    const url = typeof window !== 'undefined' ? window.location.href : '';

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ text: fullText, url });
        setShareFeedback('Shared');
        return;
      }
    } catch {
      // Fallback to clipboard.
    }

    const copied = await copyShareText(fullText);
    setShareFeedback(copied ? 'Copied' : 'Sharing unavailable');
  }, [seed, today, score, moves, highestTile, hardMode, won, lost, board, copyShareText]);

  useEffect(() => {
    const handler = (e) => {
      if (suspended || !shouldHandleGameKey(e, { isFocused })) return;
      if (Object.values(directions).some(key => key.toLowerCase() === e.key.toLowerCase())) return;
      if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') {
        consumeGameKey(e);
        undo();
      }
      if (e.key === 'r' || e.key === 'R') {
        consumeGameKey(e);
        reset();
      }
      if (e.key === 's' || e.key === 'S') {
        consumeGameKey(e);
        shareRun();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [directions, undo, reset, shareRun, isFocused, suspended]);

  const sortedHistory = useMemo(
    () => [...scoreHistory].sort((a, b) => b.score - a.score),
    [scoreHistory],
  );
  const frame = replaying && replayFrame ? replayFrame : { board, score, moves, combo, highestTile };
  const hintLabel = hint ? hint.replace('Arrow', '') : '—';
  const milestoneDisplay = milestoneValue >= 256 ? milestoneValue : '—';
  const statusMessage = useMemo(() => {
    if (replaying) return 'Replay in progress.';
    if (won) return '2048 achieved! Continue playing or start a new run.';
    if (lost) return 'No more moves left. Reset to chase a new high score.';
    if (paused) return 'Game paused.';
    if (demo) return 'Autoplay demo is exploring moves.';
    return 'Slide equal tiles together to reach 2048.';
  }, [won, lost, paused, demo, replaying]);
  const colors = SKINS[skin] || tileColors;
  const tileBaseClasses =
    'relative flex aspect-square w-full items-center justify-center rounded-xl border border-white/5 text-[clamp(0.8rem,6cqw,1.5rem)] font-bold shadow-[0_18px_35px_rgba(15,23,42,0.55)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform backdrop-blur-sm';
  const infoCardClass =
    'rounded-2xl border border-white/5 bg-slate-900/60 p-4 shadow-[0_35px_60px_rgba(2,6,23,0.45)] backdrop-blur';
  const boardContainerClass =
    'relative aspect-square w-full max-w-[clamp(14rem,100cqh_-_1rem,28rem)] overflow-hidden [container-type:inline-size] rounded-3xl border border-white/5 bg-slate-950/80 p-4 shadow-[0_40px_80px_rgba(2,6,23,0.6)] backdrop-blur';
  const instructionsCopy = isTouch
    ? 'Swipe or tap an arrow to merge equal tiles.'
    : [
      [directions.left, directions.up, directions.down, directions.right].map(shortGameKey).join(' ') + ' · Swipe or gamepad',
      !Object.values(directions).some(key => key.toLowerCase() === 'u') && 'U to undo',
      !Object.values(directions).some(key => key.toLowerCase() === 'r') && 'R to reset',
    ].filter(Boolean).join(' · ');

  const controls = (
    <div className="run-tools">
      <button
        type="button"
        onClick={reset}
        disabled={suspended}
        aria-label="Reset game"
        className="rounded-xl bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 px-4 py-2 font-semibold text-slate-100 shadow-[0_12px_24px_rgba(15,23,42,0.45)] transition hover:from-slate-600 hover:to-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
      >
        Reset
      </button>
      <button
        type="button"
        onClick={undo}
        aria-label="Undo last move"
        disabled={suspended || history.length === 0 || undosLeft === 0}
        className="rounded-xl bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 px-4 py-2 font-semibold text-slate-100 shadow-[0_12px_24px_rgba(15,23,42,0.45)] transition hover:from-slate-600 hover:to-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Undo ({undosLeft})
      </button>
      <button
        type="button"
        onClick={shareRun}
        aria-label="Share run"
        className="rounded-xl bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 px-4 py-2 font-semibold text-slate-100 shadow-[0_12px_24px_rgba(15,23,42,0.45)] transition hover:from-slate-600 hover:to-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
      >
        Share run
      </button>
      <button
        type="button"
        disabled={suspended || won || lost || (!hint && !demo)}
        onClick={() => setDemo((d) => !d)}
        aria-label={demo ? 'Stop autoplay demo' : 'Start autoplay demo'}
        className={`rounded-xl px-4 py-2 font-semibold shadow-[0_12px_24px_rgba(15,23,42,0.45)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
          demo
            ? 'bg-gradient-to-br from-cyan-500 via-cyan-600 to-sky-600 text-slate-900'
            : 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 text-slate-100 hover:from-slate-600 hover:to-slate-800'
        }`}
      >
        {demo ? 'Stop demo' : 'Play demo'}
      </button>
      <div className="text-xs font-semibold text-cyan-200" aria-live="polite">
        {shareFeedback}
      </div>
    </div>
  );

  const touchControls = isTouch ? (
    <div role="group" aria-label="Move tiles" className="touch-pad mt-3 grid w-full max-w-xs grid-cols-3 gap-2 text-lg">
      <div />
      <button
        type="button"
        disabled={suspended || won || lost}
        onClick={() => handlePlayerDirection({ x: 0, y: -1 })}
        className="rounded-xl bg-slate-800/80 px-4 py-3 shadow transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        aria-label="Move up"
      >
        ↑
      </button>
      <div />
      <button
        type="button"
        disabled={suspended || won || lost}
        onClick={() => handlePlayerDirection({ x: -1, y: 0 })}
        className="rounded-xl bg-slate-800/80 px-4 py-3 shadow transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        aria-label="Move left"
      >
        ←
      </button>
      <button
        type="button"
        disabled={suspended || won || lost}
        onClick={() => handlePlayerDirection({ x: 0, y: 1 })}
        className="rounded-xl bg-slate-800/80 px-4 py-3 shadow transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        aria-label="Move down"
      >
        ↓
      </button>
      <button
        type="button"
        disabled={suspended || won || lost}
        onClick={() => handlePlayerDirection({ x: 1, y: 0 })}
        className="rounded-xl bg-slate-800/80 px-4 py-3 shadow transition hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        aria-label="Move right"
      >
        →
      </button>
    </div>
  ) : null;

  const settingsPanel = (
    <div className="flex flex-col gap-3 text-sm text-slate-100">
      <label className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-slate-900/60 px-3 py-2">
        <span>
          <span className="block font-semibold">Hard mode</span>
          <span className="text-xs text-slate-400">Adds an extra tile after every move.</span>
        </span>
        <input
          type="checkbox"
          checked={hardMode}
          onChange={() => setHardMode(!hardMode)}
          aria-label="Toggle hard mode"
          className="h-4 w-4 accent-cyan-400"
        />
      </label>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-slate-900/60 px-3 py-2">
        <span>
          <span className="block font-semibold">Coach overlay</span>
          <span className="text-xs text-slate-400">Shows heuristic scores for each direction.</span>
        </span>
        <input
          type="checkbox"
          checked={coach}
          onChange={() => setCoach(!coach)}
          aria-label="Toggle coach overlay"
          className="h-4 w-4 accent-cyan-400"
        />
      </label>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-slate-900/60 px-3 py-2">
        <span className="font-semibold">Skin</span>
        <select
          value={skin}
          onChange={(e) => setSkin(e.target.value)}
          className="rounded-lg border border-white/10 bg-slate-800/80 px-2 py-1 text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {Object.keys(SKINS).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <GameLayout gameId="2048" controlHint={instructionsCopy} score={frame.score} highScore={highScore} isFocused={isFocused}
      onOverlayChange={setOverlayOpen} recorder={recorder}>
      <div className="tile-shell h-full">
      <GameShell
        game="2048"
        speedLabel="Demo speed"
        muteTarget="vibration"
        onSpeedChange={setDemoSpeed}
        onMuteChange={setFeedbackMuted}
        preferences={{ hardMode, coach, skin }}
        applyPreferences={(values) => {
          if (typeof values.hardMode !== 'boolean' || typeof values.coach !== 'boolean'
            || typeof values.skin !== 'string' || !Object.hasOwn(SKINS, values.skin)) return false;
          setHardMode(values.hardMode);
          setCoach(values.coach);
          setSkin(values.skin);
          return true;
        }}
        settings={settingsPanel}
        onPause={() => setPaused(true)}
        onResume={() => setPaused(false)}
        isFocused={isFocused && !overlayOpen && !replaying}
      >
        <div className="tile-game flex flex-wrap items-start justify-center gap-3 p-2 text-slate-100">
          <div className={`${infoCardClass} metrics order-2 min-w-0 max-w-md flex-[1_1_15rem] space-y-3`} aria-live="polite" aria-atomic="true">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Score</p>
                <p className={`text-2xl font-bold text-white ${scorePop ? 'score-pop' : ''}`}>
                  {frame.score.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">High score</p>
                <p className="text-2xl font-bold text-cyan-200">{highScore.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Best tile</p>
                <p className="text-2xl font-bold text-emerald-300">{frame.highestTile}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Milestone</p>
                <p className="text-2xl font-bold text-amber-300">{milestoneDisplay}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Moves</p>
                <p className="text-xl font-semibold">{frame.moves}</p>
              </div>
              <div data-testid="combo-meter">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Combo</p>
                <p className="text-xl font-semibold">{frame.combo}</p>
              </div>
              <div data-testid="hint-display">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Hint</p>
                <p className="text-xl font-semibold">{hintLabel}</p>
            {coach && hint && !replaying && <p className="text-xs text-cyan-200">{describeMerge(board, hint)}</p>}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Rewinds left</p>
                <p className="text-xl font-semibold">{undosLeft}</p>
              </div>
            </div>
            <p className="sr-only">Moves: {frame.moves}</p>
            {controls}
            <p className="text-xs uppercase tracking-wide text-slate-300">Daily record: tile {best}</p>
            <p
              className={`text-sm font-medium ${
                won
                  ? 'text-emerald-300'
                  : lost
                  ? 'text-rose-300'
                  : paused
                  ? 'text-amber-300'
                  : 'text-slate-200'
              }`}
            >
              {statusMessage}
            </p>
          </div>
          <div className="order-1 flex min-w-0 max-w-md flex-[1_1_20rem] flex-col items-center gap-3">
            <div className={`tile-board ${boardContainerClass}`} ref={boardRef}>
              <div ref={celebrationRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" />
              <div
                className="grid aspect-square w-full grid-rows-4 gap-2 sm:gap-3"
                role="grid"
                aria-label="2048 board"
              >
                {frame.board.map((row, rIdx) => (
                  <div key={rIdx} role="row" className="grid grid-cols-4 gap-2 sm:gap-3">
                    {row.map((cell, cIdx) => {
                      const key = `${rIdx}-${cIdx}`;
                      const classes = `${tileBaseClasses} ${
                        cell
                          ? colors[cell] || 'bg-slate-700/80 text-slate-100'
                          : 'bg-slate-900/40 text-transparent shadow-inner border border-slate-800/60'
                      } ${animCells.has(key) ? 'tile-pop' : ''} ${
                        mergeCells.has(key) ? 'tile-merge' : ''
                      } ${glowCells.has(key) ? 'tile-glow' : ''}`;
                      return (
                        <div key={key} className="relative">
                          <div
                            role="gridcell"
                            aria-label={
                              cell
                                ? `Tile ${cell}`
                                : `Empty tile row ${rIdx + 1} column ${cIdx + 1}`
                            }
                            className={classes}
                            data-value={cell}
                            data-digits={String(cell).length}
                          >
                            {highContrast && cell !== 0 && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl text-white/60 mix-blend-plus-lighter"
                              >
                                {tileSymbols[cell] || ''}
                              </span>
                            )}
                            <span className="relative z-10">{cell || ''}</span>
                            {mergeCells.has(key) && <span className="merge-ripple" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              {!replaying && coach && moveScores && (
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute left-1/2 top-3 -translate-x-1/2 text-xs font-semibold text-cyan-200">
                    ↑ {moveScores.ArrowUp !== undefined ? Math.round(moveScores.ArrowUp) : ''}
                  </div>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs font-semibold text-cyan-200">
                    ↓ {moveScores.ArrowDown !== undefined ? Math.round(moveScores.ArrowDown) : ''}
                  </div>
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-cyan-200">
                    ← {moveScores.ArrowLeft !== undefined ? Math.round(moveScores.ArrowLeft) : ''}
                  </div>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-cyan-200">
                    → {moveScores.ArrowRight !== undefined ? Math.round(moveScores.ArrowRight) : ''}
                  </div>
                </div>
              )}
              {!replaying && (won || lost) && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-3xl bg-slate-950/80 text-2xl font-semibold text-white">
                  <span>{won ? 'You reached 2048!' : 'Game over'}</span>
                  {won && hasMoves(board) && (
                    <button type="button" className="rounded-lg bg-cyan-300 px-4 py-2 text-base text-slate-950"
                      onClick={() => setWon(false)}>
                      Continue
                    </button>
                  )}
                  <button type="button" className="rounded-lg bg-slate-700 px-4 py-2 text-base" onClick={reset}>
                    New game
                  </button>
                </div>
              )}
            </div>
            {touchControls}
          </div>
          {sortedHistory.length > 0 && (
            <div className={`${infoCardClass} order-3 w-full`}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                High score ledger
              </h3>
              <ol className="mt-3 space-y-2 text-sm text-slate-200">
                {sortedHistory.map((entry, index) => (
                  <li
                    key={`${entry.date}-${index}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/40 px-3 py-2"
                  >
                    <span className="flex items-center gap-3">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-800/80 text-xs font-semibold text-slate-300">
                        {index + 1}
                      </span>
                      <span>
                        {new Date(entry.date).toLocaleDateString()} · Tile {entry.bestTile}
                      </span>
                    </span>
                    <span className="font-semibold text-slate-100">
                      {entry.score.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </GameShell>
        <style jsx>{`
          .tile-shell { container: tiles / size; }
          .tile-game { background: radial-gradient(ellipse at 26% 0,#183350,#081526 76%); }
          .tile-board { border-radius: 19px; padding: 10px; background: #0b1b30; border: 1px solid #3c536b; }
          .tile-board [role=grid], .tile-board [role=row] { gap: clamp(4px,2.7cqw,10px); }
          .tile-board [role=gridcell] {
            border-radius: 16%; font: 750 clamp(16px,9cqw,38px) system-ui; letter-spacing: -.04em;
            border-color: #ffffff29; box-shadow: inset 0 2px #ffffff40,inset 0 -4px #03152b24,0 2px 0 #020c19;
          }
          .tile-board [data-digits="3"] { font-size: 8cqw; }
          .tile-board [data-digits="4"] { font-size: 6.6cqw; }
          .tile-board [data-digits="5"], .tile-board [data-digits="6"] { font-size: 5.4cqw; }
          .tile-board [data-value="0"] { background: #19304a; border-color: #253e5d; box-shadow: inset 0 2px 5px #020a1766; }
          .metrics { padding: 11px; background: #0e2036; border-color: #284461; }
          .metrics > .grid { grid-template-columns: repeat(4,minmax(0,1fr)); gap: 10px 4px; }
          .metrics > .grid p:first-child { font-size: 10px; color: #abc7de; letter-spacing: 0; }
          .metrics > .grid p:last-child { font-size: 18px; line-height: 1.25; overflow-wrap: anywhere; }
          .metrics :global(.run-tools) { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px; }
          .metrics :global(.run-tools button) { border: 1px solid #3a5573; padding: 7px 4px; border-radius: 9px;
            font-size: 14px; background: #243f5d; box-shadow: 0 2px 0 #030c18; color: white; }
          .metrics :global(.run-tools button:nth-child(2)) { background: #ffd775; color: #211706; }
          .metrics :global(.run-tools button:enabled:hover) { filter: brightness(1.18); }
          .metrics :global(.run-tools div) { grid-column: 1/-1; }
          .metrics :global(.run-tools div:empty) { display: none; }
          @container tiles (max-width: 559px) {
            .tile-shell :global([aria-label="Game controls"]) { padding: 5px 7px; gap: 6px; justify-content: center; }
            .tile-shell :global([aria-label="Game controls"] button) { flex: 1 0 auto; min-height: 38px; padding: 5px 7px; }
            .tile-shell :global([aria-label="Game controls"]:has([aria-expanded="false"]) label),
            .tile-shell :global([aria-label="Game controls"]:has([aria-expanded="false"]) [aria-label$=" Settings"]) { display: none; }
            .tile-shell :global([aria-label="Game controls"] label) { order: 1; }
            .tile-game { gap: 8px; }
            .tile-game > .order-1 { flex-basis: 100%; gap: 7px; }
            .tile-board { max-width: clamp(170px,100cqh - 150px,448px); }
            .tile-game :global(.touch-pad) { margin: 0; grid-template-columns: repeat(4,minmax(0,1fr)); max-width: 100%; }
            .tile-game :global(.touch-pad > div) { display: none; }
            .tile-game :global(.touch-pad button) { min-height: 44px; padding: 4px; font-size: 22px;
              background: #1e3856; color: #e2f4ff; border: 1px solid #395776; touch-action: manipulation; }
            .tile-game :global(.touch-pad [aria-label="Move left"]) { order: -1; }
            .metrics { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px 6px; padding: 8px; }
            .metrics > *, .metrics :global(.run-tools div) { grid-column: 1/-1; margin: 0; }
            .metrics :global(.run-tools) { display: contents; }
            .metrics :global(.run-tools button:nth-child(-n+2)) { order: -1; min-height: 44px; font-size: 16px; touch-action: manipulation; }
          }
          @container tiles (max-width: 559px) and (max-height: 425px) {
            .tile-game { gap: 4px; padding: 4px; }
            .tile-game > .order-1 { gap: 4px; }
            .metrics { padding: 4px; }
          }
          @container tiles (min-width: 560px) and (max-height: 335px) {
            .tile-shell :global(.game-shell) { display: grid; grid-template-columns: minmax(0,1fr) 139px; grid-template-rows: 100%; }
            .tile-shell :global([aria-label="Game controls"]) { grid-area: 1/2; align-content: start; gap: 4px; padding: 5px; overflow: auto; }
            .tile-shell :global([aria-label="Game controls"] label) { font-size: 12px; flex-wrap: wrap; }
            .tile-shell :global(.game-shell > div:last-of-type) { grid-area: 1/1; overflow: auto; }
            .tile-shell :global(.game-settings), .tile-shell :global(.game-shell > p) { grid-area: 1/1; z-index: 2; overflow: auto; background: #112237; }
            .tile-game { padding: 5px; gap: 7px; }
            .tile-game > .order-1 { flex: 0 0 clamp(154px,min(41cqw,100cqh - 12px),318px); position: sticky; top: 6px; }
            .tile-board { padding: 5px; border-radius: 12px; }
            .metrics { padding: 6px; }
            .metrics > .grid { gap: 4px; }
            .metrics :global(.run-tools button) { padding: 4px; }
          }
          @media (prefers-reduced-motion: reduce) {
            .tile-game [role=gridcell], .tile-game .merge-ripple { animation: none; transition: none; }
          }
        `}</style>
      </div>
    </GameLayout>
  );
};

export { slide };
export default Game2048;
