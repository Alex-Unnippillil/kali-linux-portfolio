
import React, {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Overlay } from './Games/common';
import {
  BOARD_WIDTH,
  GEM_IDS,
  createPlayableBoard,
  detonateColorBomb,
  findFirstPossibleMove,
  findMatches,
  hasPossibleMoves,
  initialBoosters,
  isCandyCrushSessionV1,
  isAdjacent,
  resolveBoard,
  scoreCascade,
  shuffleBoard,
  syncCandyIdCounterFromBoard,
  swapCandies,
  useCandyCrushStats,
} from './candy-crush-logic';
import usePersistentState from '../../hooks/usePersistentState';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { getAudioContext } from '../../utils/audio';

const MOVES_PER_LEVEL = 24;
const SESSION_KEY = 'candy-crush:session';

const computeTargetScore = (level) => 750 + (level - 1) * 320;

const cascadePoints = (result) => result.cascades.reduce(
  (total, cascade, index) => total + scoreCascade(cascade, index + 1),
  0,
);

const isBoolean = (value) => typeof value === 'boolean';

const GEM_LIBRARY = {
  aurora: {
    label: 'Aurora Prism',
    base: '#38bdf8',
    mid: '#2563eb',
    glow: '#bae6fd',
    shadow: '#0f172a',
    highlight: '#f8fafc',
    accent: '#22d3ee',
    symbol: '◆',
    pattern: '#1e3a8a',
  },
  solstice: {
    label: 'Solstice Ember',
    base: '#f97316',
    mid: '#ea580c',
    glow: '#fed7aa',
    shadow: '#7c2d12',
    highlight: '#fff7ed',
    accent: '#fb923c',
    symbol: '⬢',
    pattern: '#7c2d12',
  },
  abyss: {
    label: 'Abyss Crystal',
    base: '#6366f1',
    mid: '#4338ca',
    glow: '#c7d2fe',
    shadow: '#1e1b4b',
    highlight: '#eef2ff',
    accent: '#818cf8',
    symbol: '⬣',
    pattern: '#312e81',
  },
  ion: {
    label: 'Ion Spark',
    base: '#52f6ac',
    mid: '#0aa37b',
    glow: '#c1ffdb',
    shadow: '#083344',
    highlight: '#ecfeff',
    accent: '#67e8f9',
    symbol: '⬡',
    pattern: '#134e4a',
  },
  pulse: {
    label: 'Pulse Bloom',
    base: '#f472b6',
    mid: '#ec4899',
    glow: '#fbcfe8',
    shadow: '#831843',
    highlight: '#fdf2f8',
    accent: '#f9a8d4',
    symbol: '✶',
    pattern: '#701a75',
  },
};

const fallbackGem = {
  label: 'Unknown Gem',
  base: '#94a3b8',
  mid: '#64748b',
  glow: '#cbd5f5',
  shadow: '#0f172a',
  highlight: '#f8fafc',
  accent: '#e2e8f0',
  symbol: '?',
  pattern: '#475569',
};

const getGem = (id) => GEM_LIBRARY[id] ?? fallbackGem;

// Separate silhouettes stay recognizable without relying on hue.
const gemCuts = {
  aurora: 'M50 4 94 44 50 96 6 44Z',
  solstice: 'M50 5 92 29 92 71 50 95 8 71 8 29Z',
  abyss: 'M24 8H76L92 24V76L76 92H24L8 76V24Z',
  ion: 'M44 9Q50 0 56 9L94 79Q98 90 87 90H13Q2 90 6 79Z',
  pulse: 'M50 4 66 31 97 38 75 62 79 93 50 79 21 93 25 62 3 38 34 31Z',
};

const GemSprite = React.memo(function GemSprite({ cell, gem, colorblindMode }) {
  const id = React.useId();
  const cut = gemCuts[cell.gem] || gemCuts.aurora;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`cut-${id}`} x1="0%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor={gem.glow} />
          <stop offset="35%" stopColor={gem.base} />
          <stop offset="88%" stopColor={gem.mid} />
          <stop offset="100%" stopColor={gem.shadow} />
        </linearGradient>
        <clipPath id={`edge-${id}`}><path d={cut} /></clipPath>
      </defs>
      <path d={cut} fill={`url(#cut-${id})`} stroke={gem.glow} strokeWidth="2.4" strokeLinejoin="round" />
      <g clipPath={`url(#edge-${id})`}>
        <path d="M0 0H50L32 34 0 52ZM70 33 104 21V62Z" fill={gem.highlight} opacity=".44" />
        <path d="M0 51 34 64 51 102H0ZM70 34 102 65V96L66 67Z" fill={gem.shadow} opacity=".43" />
        <path d="M34 64 66 67 52 99Z" fill={gem.highlight} opacity=".31" />
        <path d="M32 34 48 22 70 33 66 66 34 64Z" fill={gem.glow} opacity=".26" />
        <path d="M24 34 47 19 65 24 39 28Z" fill="#fff" opacity=".8" />
      </g>
      {colorblindMode && (
        <>
          <circle cx="50" cy="52" r="24" fill={gem.pattern} />
          <text x="50" y="53" fontSize="29" fontWeight="bold" fill="white" textAnchor="middle" dominantBaseline="middle">
            {gem.symbol}
          </text>
        </>
      )}
    </svg>
  );
});

const CandyCrush = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const reducedMotion = usePrefersReducedMotion();
  const swipe = useRef(null);
  const skipClick = useRef(false);
  const rngRef = useRef(() => Math.random());
  const [board, setBoard] = useState(() => createPlayableBoard(BOARD_WIDTH, GEM_IDS, rngRef.current));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [moves, setMoves] = useState(0);
  const [movesLeft, setMovesLeft] = useState(MOVES_PER_LEVEL);
  const [level, setLevel] = useState(1);
  const [targetScore, setTargetScore] = useState(() => computeTargetScore(1));
  const [message, setMessage] = useState('Match three gems to ignite the cascade.');
  const [selected, setSelected] = useState(null);
  const [boosters, setBoosters] = useState(() => ({ ...initialBoosters }));
  const [paused, setPaused] = useState(false);
  const [lastCascade, setLastCascade] = useState(null);
  const [comboBanner, setComboBanner] = useState(null);
  const [particleBursts, setParticleBursts] = useState([]);
  const [levelComplete, setLevelComplete] = useState(false);
  const [levelFailed, setLevelFailed] = useState(false);
  const [showEndScreen, setShowEndScreen] = useState(false);
  const [colorblindMode, setColorblindMode] = usePersistentState(
    'candy-crush:colorblind',
    false,
    isBoolean,
  );
  const dragSource = useRef(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const started = useRef(false);
  const burstTimers = useRef([]);
  const gridCellRefs = useRef([]);
  const hintTimeout = useRef(null);
  const { bestScore, bestStreak, updateStats } = useCandyCrushStats();
  const [muted, setMuted] = usePersistentState('candy-crush:muted', false, isBoolean);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hintMove, setHintMove] = useState(null);
  const [sessionHydrated, setSessionHydrated] = useState(false);
  const [sessionSavedAt, setSessionSavedAt] = useState(null);

  const playTone = useCallback(
    (frequency, duration = 0.35) => {
      if (muted || typeof window === 'undefined') return;
      try {
        const ctx = getAudioContext();
        const now = ctx.currentTime;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(frequency, now);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.22, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        oscillator.start(now);
        oscillator.stop(now + duration + 0.05);
      } catch (error) {
        // Ignore AudioContext errors in environments without audio support.
      }
    },
    [muted],
  );

  const playMatchSound = useCallback(() => playTone(760, 0.3), [playTone]);
  const playFailSound = useCallback(() => playTone(220, 0.25), [playTone]);

  const queueBurst = useCallback((burst) => {
    setParticleBursts((prev) => [...prev, burst]);
    if (typeof window !== 'undefined') {
      const timer = window.setTimeout(() => {
        setParticleBursts((prev) => prev.filter((item) => item.id !== burst.id));
        burstTimers.current = burstTimers.current.filter((value) => value !== timer);
      }, 900);
      burstTimers.current.push(timer);
    }
  }, []);

  useEffect(
    () => () => {
      if (typeof window === 'undefined') return;
      burstTimers.current.forEach((timer) => window.clearTimeout(timer));
      burstTimers.current = [];
    },
    [],
  );

  useEffect(
    () => () => {
      if (typeof window === 'undefined') return;
      if (hintTimeout.current) {
        window.clearTimeout(hintTimeout.current);
        hintTimeout.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    if (typeof window === 'undefined') {
      setSessionHydrated(true);
      return;
    }

    let raw;
    try {
      raw = window.localStorage.getItem(SESSION_KEY);
    } catch {
      setSaveFailed(true);
    }
    if (!raw) {
      setSessionHydrated(true);
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      if (isCandyCrushSessionV1(parsed)) {
        syncCandyIdCounterFromBoard(parsed.board);
        setBoard(parsed.board);
        setScore(parsed.score);
        setStreak(parsed.streak);
        setMoves(parsed.moves);
        setMovesLeft(parsed.movesLeft);
        setLevel(parsed.level);
        setTargetScore(parsed.targetScore || computeTargetScore(parsed.level));
        setBoosters(parsed.boosters ?? { ...initialBoosters });
        setPaused(parsed.paused);
        setLevelComplete(parsed.levelComplete);
        setLevelFailed(parsed.levelFailed);
        setShowEndScreen(parsed.showEndScreen);
        setActiveIndex(parsed.activeIndex ?? 0);
        setSelected(null);
        setHintMove(null);
        setSessionSavedAt(parsed.savedAt);
        if (hintTimeout.current) {
          window.clearTimeout(hintTimeout.current);
          hintTimeout.current = null;
        }
        started.current = parsed.started;
        // A legacy save may still contain an unresolved match.
        if (parsed.cascadeSource === 'player' && findMatches(parsed.board).length) {
          const result = resolveBoard(parsed.board, BOARD_WIDTH, GEM_IDS, rngRef.current);
          setBoard(result.board);
          setScore(parsed.score + cascadePoints(result));
          setStreak(parsed.streak + 1);
        }
      }
    } catch (error) {
      // Ignore invalid/corrupt session payloads.
    }

    setSessionHydrated(true);
  }, []);

  useEffect(() => {
    if (!sessionHydrated || typeof window === 'undefined') return;

    const session = {
      schemaVersion: 1,
      savedAt: Date.now(),
      board,
      score,
      streak,
      moves,
      movesLeft,
      level,
      targetScore,
      boosters,
      paused,
      levelComplete,
      levelFailed,
      showEndScreen,
      activeIndex,
      started: started.current,
      cascadeSource: 'auto',
    };

    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setSessionSavedAt(session.savedAt);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [
    activeIndex,
    board,
    boosters,
    level,
    levelComplete,
    levelFailed,
    moves,
    movesLeft,
    paused,
    score,
    sessionHydrated,
    showEndScreen,
    streak,
    targetScore,
  ]);

  const stats = useMemo(
    () => [
      { label: 'Level', value: level },
      { label: 'Score', value: score },
      { label: 'Target', value: targetScore },
      { label: 'Moves Used', value: moves },
      { label: 'Moves Left', value: Math.max(movesLeft, 0) },
      { label: 'Streak', value: streak },
      { label: 'Best Score', value: bestScore },
      { label: 'Best Streak', value: bestStreak },
    ],
    [bestScore, bestStreak, level, moves, movesLeft, score, streak, targetScore],
  );

  useEffect(() => {
    updateStats(score, streak);
  }, [score, streak, updateStats]);

  useEffect(() => {
    const target = gridCellRefs.current[activeIndex];
    if (target && target !== document.activeElement && gridCellRefs.current.includes(document.activeElement)) {
      target.focus();
    }
  }, [activeIndex]);

  useEffect(() => {
    if (!comboBanner) return;
    const timer = setTimeout(() => setComboBanner(null), 1600);
    return () => clearTimeout(timer);
  }, [comboBanner]);

  useEffect(() => {
    if ((levelComplete && showEndScreen) || levelFailed) return;
    if (score >= targetScore && started.current) {
      setLevelComplete(true);
      setShowEndScreen(true);
      setPaused(true);
      setMessage('Objective complete. Celebrate the breach!');
    }
  }, [score, targetScore, levelComplete, showEndScreen, levelFailed]);

  useEffect(() => {
    if (movesLeft > 0 || levelComplete || levelFailed) return;
    if (score < targetScore) {
      setLevelFailed(true);
      setShowEndScreen(true);
      setPaused(true);
      setMessage('Out of moves. Deploy boosters or try again.');
    }
  }, [movesLeft, levelComplete, levelFailed, score, targetScore]);

  // Resolve the board and award the cascade in the same turn as the move.
  // The level outcome must include points from the final available move.
  const settleBoard = useCallback((next) => {
    const result = resolveBoard(next, BOARD_WIDTH, GEM_IDS, rngRef.current);
    setBoard(result.board);
    const chain = result.cascades.length;
    if (!chain) return;
    const points = cascadePoints(result);
    const positions = Array.from(new Set(result.cascades.flatMap((cascade) => cascade.matches.flat())));
    const colors = positions.map((index) => next[index].gem);
    setScore((prev) => prev + points);
    setLastCascade({ chain, cleared: result.cleared, points, positions });
    setMessage(`${chain > 1 ? `Chain ×${chain}! ` : ''}Cleared ${result.cleared} gems (+${points}).`);
    setComboBanner({ id: `${Date.now()}-${chain}`, chain, points });
    queueBurst({ id: `${Date.now()}-${Math.random()}`, positions, colors });
    playMatchSound();
    setStreak((prev) => prev + 1);
  }, [playMatchSound, queueBurst]);

  const isInteractionDisabled = !isFocused || paused || levelComplete || levelFailed || showEndScreen;

  const clearHint = useCallback(() => {
    if (typeof window !== 'undefined' && hintTimeout.current) {
      window.clearTimeout(hintTimeout.current);
      hintTimeout.current = null;
    }
    setHintMove(null);
  }, []);

  const regenerateBoard = useCallback(
    (nextMessage) => {
      setBoard(createPlayableBoard(BOARD_WIDTH, GEM_IDS, rngRef.current));
      setSelected(null);
      setActiveIndex(0);
      clearHint();
      setLastCascade(null);
      setComboBanner(null);
      setParticleBursts([]);
      setMessage(nextMessage);
    },
    [clearHint],
  );

  const attemptSwap = useCallback(
    (from, to) => {
      if (isInteractionDisabled) return;
      if (!isAdjacent(from, to, BOARD_WIDTH)) {
        setSelected(to);
        setMessage('Choose an adjacent gem to swap.');
        return;
      }

      const next = swapCandies(board, from, to);
      setSelected(null);
      if (!findMatches(next, BOARD_WIDTH).length) {
        setStreak(0);
        setMessage('No match. Streak reset.');
        playFailSound();
        return;
      }
      started.current = true;
      setMoves((prev) => prev + 1);
      setMovesLeft((prev) => Math.max(0, prev - 1));
      settleBoard(next);
    },
    [board, isInteractionDisabled, playFailSound, settleBoard],
  );

  const handleCellClick = useCallback(
    (index) => {
      if (isInteractionDisabled) return;
      clearHint();
      if (selected === null) {
        setSelected(index);
        setMessage('Select an adjacent gem to swap.');
        return;
      }
      if (selected === index) {
        setSelected(null);
        return;
      }
      attemptSwap(selected, index);
    },
    [attemptSwap, clearHint, isInteractionDisabled, selected],
  );

  const startSwipe = (event, index) => {
    skipClick.current = false;
    if (isInteractionDisabled || !event.isPrimary || event.pointerType === 'mouse') return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, index };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const endSwipe = (event) => {
    const start = swipe.current;
    if (!start || start.id !== event.pointerId || isInteractionDisabled) return;
    swipe.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const threshold = Math.max(8, event.currentTarget.clientWidth * .35);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    skipClick.current = true;
    const delta = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * BOARD_WIDTH;
    const target = start.index + delta;
    if (target < 0 || target >= board.length || !isAdjacent(start.index, target, BOARD_WIDTH)) return;
    clearHint();
    setActiveIndex(target);
    attemptSwap(start.index, target);
  };

  const handleDragStart = useCallback(
    (index, event) => {
      if (isInteractionDisabled) return;
      dragSource.current = index;
      setActiveIndex(index);
      clearHint();
      setSelected(index);
      if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
      }
    },
    [clearHint, isInteractionDisabled],
  );

  const handleDrop = useCallback(
    (index) => {
      if (isInteractionDisabled) return;
      if (dragSource.current === null) return;
      attemptSwap(dragSource.current, index);
      dragSource.current = null;
    },
    [attemptSwap, isInteractionDisabled],
  );

  const handleDragEnd = useCallback(() => {
    dragSource.current = null;
    setSelected(null);
  }, []);

  const handleShuffle = useCallback(() => {
    if (isInteractionDisabled) return;
    if (!boosters.shuffle) return;
    setBoosters((prev) => ({ ...prev, shuffle: prev.shuffle - 1 }));
    started.current = true;
    setMoves((prev) => prev + 1);
    setMovesLeft((prev) => Math.max(0, prev - 1));
    setSelected(null);
    clearHint();
    setMessage('Grid reconfigured. Seek new breaches.');
    settleBoard(shuffleBoard(board, rngRef.current));
  }, [board, boosters.shuffle, clearHint, isInteractionDisabled, settleBoard]);

  const handleColorBomb = useCallback(() => {
    if (isInteractionDisabled || !boosters.colorBomb) return;
    const result = detonateColorBomb(board, BOARD_WIDTH, GEM_IDS, rngRef.current);
    const { removed, color: detonatedColor } = result;
    if (!removed) return;
    const cascadePositions = board
      .map((cell, index) => (cell.gem === detonatedColor ? index : null))
      .filter((index) => index !== null);
    started.current = true;
    setBoosters((prev) => ({ ...prev, colorBomb: prev.colorBomb - 1 }));
    setSelected(null);
    const bonus = removed * 12;
    setScore((prev) => prev + bonus);
    setMoves((prev) => prev + 1);
    setMovesLeft((prev) => Math.max(0, prev - 1));
    clearHint();
    setMessage(`Color bomb cleared ${removed} gems (+${bonus}).`);
    setLastCascade({ chain: 1, cleared: removed, points: bonus, positions: cascadePositions });
    queueBurst({
      id: `${Date.now()}-bomb`,
      positions: cascadePositions,
      colors: cascadePositions.map(() => detonatedColor ?? GEM_IDS[0]),
    });
    playMatchSound();
    settleBoard(result.board);
  }, [board, boosters.colorBomb, clearHint, isInteractionDisabled, playMatchSound, queueBurst, settleBoard]);

  const resetBoardState = useCallback(
    (nextLevel) => {
      setBoard(createPlayableBoard(BOARD_WIDTH, GEM_IDS, rngRef.current));
      setScore(0);
      setStreak(0);
      setMoves(0);
      setMovesLeft(MOVES_PER_LEVEL);
      setBoosters({ ...initialBoosters });
      setSelected(null);
      setActiveIndex(0);
      clearHint();
      setLastCascade(null);
      setComboBanner(null);
      setParticleBursts([]);
      setPaused(false);
      setShowEndScreen(false);
      setLevelFailed(false);
      setLevelComplete(false);
      started.current = false;
      setMessage(nextLevel ? 'New objective loaded. Chain the hacks!' : 'New grid ready. Match three gems!');
    },
    [clearHint],
  );

  const handleReset = useCallback(() => {
    setLevel(1);
    setTargetScore(computeTargetScore(1));
    resetBoardState(false);
  }, [resetBoardState]);

  const handleNextLevel = useCallback(() => {
    setLevel(level + 1);
    setTargetScore(computeTargetScore(level + 1));
    resetBoardState(true);
  }, [level, resetBoardState]);

  const handleRetryLevel = useCallback(() => {
    setTargetScore(computeTargetScore(level));
    resetBoardState(false);
  }, [level, resetBoardState]);

  const handlePause = useCallback(() => {
    if (levelComplete || levelFailed) return;
    setPaused(true);
    clearHint();
    setMessage('Game paused.');
  }, [clearHint, levelComplete, levelFailed]);

  const handleResume = useCallback(() => {
    if (showEndScreen) return;
    setPaused(false);
    setMessage('Game resumed.');
  }, [showEndScreen]);

  const handleToggleSound = useCallback(
    (nextMuted) => {
      setMuted(nextMuted);
      setMessage(nextMuted ? 'Sound muted.' : 'Sound on.');
    },
    [setMuted],
  );

  const toggleColorblind = useCallback(() => {
    setColorblindMode((prev) => !prev);
    setMessage(colorblindMode ? 'Standard palette enabled.' : 'Colorblind palette enabled.');
  }, [colorblindMode, setColorblindMode]);

  const handleHint = useCallback(() => {
    if (isInteractionDisabled) return;
    const hint = findFirstPossibleMove(board, BOARD_WIDTH);
    if (!hint) {
      regenerateBoard('No moves detected. Rebooting the grid.');
      return;
    }
    clearHint();
    setHintMove(hint);
    setActiveIndex(hint[0]);
    setMessage('Hint: swap the highlighted gems to start a cascade.');
    if (typeof window !== 'undefined') {
      hintTimeout.current = window.setTimeout(() => {
        setHintMove(null);
        hintTimeout.current = null;
      }, 1400);
    }
  }, [board, clearHint, isInteractionDisabled, regenerateBoard]);

  const handleGridKeyDown = useCallback(
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key;
      const size = board.length;
      if (size === 0) return;

      const row = Math.floor(activeIndex / BOARD_WIDTH);
      const col = activeIndex % BOARD_WIDTH;
      let nextIndex = activeIndex;

      if (key === 'ArrowRight') {
        event.preventDefault();
        nextIndex = Math.min(size - 1, row * BOARD_WIDTH + Math.min(BOARD_WIDTH - 1, col + 1));
      } else if (key === 'ArrowLeft') {
        event.preventDefault();
        nextIndex = Math.max(0, row * BOARD_WIDTH + Math.max(0, col - 1));
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        nextIndex = Math.max(0, (row - 1) * BOARD_WIDTH + col);
      } else if (key === 'ArrowDown') {
        event.preventDefault();
        nextIndex = Math.min(size - 1, (row + 1) * BOARD_WIDTH + col);
      } else if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (isInteractionDisabled) return;
        clearHint();
        handleCellClick(activeIndex);
        return;
      } else if (key === 'Escape') {
        event.preventDefault();
        setSelected(null);
        clearHint();
        return;
      } else if (key === 'h' || key === 'H') {
        event.preventDefault();
        handleHint();
        return;
      } else if (key === 'p' || key === 'P') {
        event.preventDefault();
        if (showEndScreen) return;
        paused ? handleResume() : handlePause();
        return;
      } else if (key === 'm' || key === 'M') {
        event.preventDefault();
        handleToggleSound(!muted);
        return;
      } else if (key === 'r' || key === 'R') {
        event.preventDefault();
        handleRetryLevel();
        return;
      }

      if (nextIndex !== activeIndex) {
        setActiveIndex(nextIndex);
      }
    },
    [
      activeIndex,
      board.length,
      clearHint,
      handleCellClick,
      handleHint,
      handlePause,
      handleResume,
      handleRetryLevel,
      handleToggleSound,
      isInteractionDisabled,
      muted,
      paused,
      showEndScreen,
    ],
  );

  useEffect(() => {
    if (isInteractionDisabled) return;
    if (!hasPossibleMoves(board, BOARD_WIDTH)) {
      regenerateBoard('No possible moves left. Shuffling to a safe grid.');
    }
  }, [board, isInteractionDisabled, regenerateBoard]);

  const gridStyle = useMemo(
    () => ({
      gridTemplateColumns: `repeat(${BOARD_WIDTH}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${BOARD_WIDTH}, minmax(0, 1fr))`,
    }),
    [],
  );

  const scoreProgress = targetScore > 0 ? Math.min(1, score / targetScore) * 100 : 0;
  const movesProgress = Math.min(1, (MOVES_PER_LEVEL - movesLeft) / MOVES_PER_LEVEL) * 100;

  const statusLabel = levelFailed
    ? 'Level Failed'
    : levelComplete
      ? 'Level Clear'
      : paused
        ? 'Paused'
        : 'Active';

  const statusTheme = levelFailed
    ? 'border-rose-500/50 bg-rose-500/10 text-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.35)]'
    : levelComplete
      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100 shadow-[0_0_18px_rgba(16,185,129,0.35)]'
      : paused
        ? 'border-amber-500/50 bg-amber-500/10 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
        : 'border-cyan-500/60 bg-cyan-500/10 text-cyan-100 shadow-[0_0_18px_rgba(14,165,233,0.35)]';

  return (
    <div className="prism relative h-full w-full overflow-hidden">
      <div className="scroll-area relative h-full overflow-auto flex flex-col gap-3 rounded-3xl border border-cyan-500/10 [&_.game-overlay]:static [&_.game-overlay]:flex-wrap [&_.game-overlay]:self-end [&_.game-overlay]:justify-center bg-gradient-to-br from-slate-950 via-slate-950/85 to-slate-900/90 p-3 text-sm text-cyan-100 shadow-[0_0_32px_rgba(8,47,73,0.45)] backdrop-blur-xl sm:text-base">
      <Overlay
        onPause={handlePause}
        onResume={handleResume}
        muted={muted}
        paused={paused}
        onToggleSound={handleToggleSound}
        onReset={handleRetryLevel}
      />
      <div className="play-area">
        <div className="panel order-2 flex min-w-0 max-w-lg flex-col">
          <div className="title flex flex-wrap items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold uppercase tracking-[0.35em] text-cyan-200 sm:text-xl">
                Kali Crush
              </h2>
              <p className="text-xs text-cyan-300/70 sm:text-sm">
                Match three or more gems in a row.
              </p>
            </div>
            <span
              className={`inline-flex items-center justify-center rounded-full border px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.3em] transition ${statusTheme}`}
            >
              {statusLabel}
            </span>
          </div>
          <div className="stats">
            {stats.map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-cyan-500/15 bg-slate-950/60 px-4 py-3 shadow-[0_6px_22px_rgba(8,145,178,0.18)] backdrop-blur"
              >
                <div className="text-[0.65rem] font-semibold uppercase tracking-[0.4em] text-cyan-400/80">
                  {item.label}
                </div>
                <div className="mt-2 text-2xl font-semibold tabular-nums text-cyan-50">{item.value}</div>
              </div>
            ))}
          </div>
          <div className="feed rounded-2xl border border-cyan-500/15 bg-slate-950/60 px-4 py-4 shadow-[0_8px_28px_rgba(8,145,178,0.2)] backdrop-blur">
            <div className="text-[0.65rem] font-semibold uppercase tracking-[0.35em] text-cyan-400/80">Mission Feed</div>
            <p className="mt-2 text-sm leading-snug text-cyan-100" aria-live="polite" aria-atomic="true">
              {message}
            </p>
            {lastCascade && (
              <p className="mt-2 text-xs text-cyan-300/80">
                Last chain cleared {lastCascade.cleared} gems for {lastCascade.points} points
                {lastCascade.chain > 1 ? ` (x${lastCascade.chain})` : ''}.
              </p>
            )}
            {sessionHydrated && (
              <p className="mt-2 text-xs uppercase tracking-[0.2em] text-cyan-400/70">
                {saveFailed ? 'Auto-save unavailable' : 'Auto-save: ON'}{!saveFailed && sessionSavedAt ? ` • ${new Date(sessionSavedAt).toLocaleTimeString()}` : ''}
              </p>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between text-[0.6rem] uppercase tracking-[0.3em] text-cyan-400/70">
                  <span>Score Progress</span>
                  <span>{Math.round(scoreProgress)}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-900/80">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-300"
                    animate={{ width: `${scoreProgress}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[0.6rem] uppercase tracking-[0.3em] text-cyan-400/70">
                  <span>Move Usage</span>
                  <span>{Math.round(movesProgress)}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-900/80">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-400 to-rose-400"
                    animate={{ width: `${movesProgress}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="actions">
            <button
              type="button"
              onClick={handleReset}
              className="group relative overflow-hidden rounded-lg border border-cyan-500/30 bg-slate-950/70 px-4 py-2 font-semibold text-cyan-100 shadow-[0_0_18px_rgba(8,47,73,0.45)] transition hover:border-cyan-300/60 hover:text-white hover:shadow-[0_0_24px_rgba(14,165,233,0.3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
            >
              Reset to Level 1
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={isInteractionDisabled}
              className="group relative overflow-hidden rounded-lg border border-amber-400/50 bg-gradient-to-r from-amber-600/80 via-yellow-500/80 to-amber-400/80 px-4 py-2 font-semibold text-amber-50 shadow-[0_0_20px_rgba(251,191,36,0.35)] transition hover:from-amber-500/90 hover:to-yellow-400/90 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
            >
              Hint
            </button>
            <div className="group relative">
              <button
                type="button"
                onClick={handleShuffle}
                disabled={boosters.shuffle === 0 || isInteractionDisabled}
                aria-describedby="shuffle-tooltip"
                className="relative overflow-hidden rounded-lg border border-cyan-500/40 bg-gradient-to-r from-sky-700/80 via-cyan-600/80 to-sky-500/80 px-4 py-2 font-semibold text-cyan-50 shadow-[0_0_24px_rgba(14,165,233,0.35)] transition hover:from-sky-600/90 hover:to-sky-400/90 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Shuffle ({boosters.shuffle})
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-cyan-900/70">
                  <span
                    className="block h-full bg-gradient-to-r from-cyan-400 to-sky-300"
                    style={{ width: `${(boosters.shuffle / initialBoosters.shuffle) * 100}%` }}
                  />
                </span>
              </button>
              <div
                id="shuffle-tooltip"
                role="tooltip"
                className="pointer-events-none absolute left-0 z-10 mt-2 w-full rounded-lg border border-cyan-500/40 bg-slate-900/95 px-3 py-2 text-xs text-cyan-100 opacity-0 shadow-[0_0_18px_rgba(8,47,73,0.45)] transition group-hover:opacity-100 group-focus-within:opacity-100"
              >
                Rearranges the grid. Charges are limited per level.
              </div>
            </div>
            <div className="group relative">
              <button
                type="button"
                onClick={handleColorBomb}
                disabled={boosters.colorBomb === 0 || isInteractionDisabled}
                aria-describedby="bomb-tooltip"
                className="relative overflow-hidden rounded-lg border border-fuchsia-500/50 bg-gradient-to-r from-fuchsia-700/80 via-pink-600/80 to-rose-500/80 px-4 py-2 font-semibold text-fuchsia-50 shadow-[0_0_24px_rgba(217,70,239,0.35)] transition hover:from-fuchsia-600/90 hover:to-rose-400/90 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
              >
                Color Bomb ({boosters.colorBomb})
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-rose-900/70">
                  <span
                    className="block h-full bg-gradient-to-r from-fuchsia-400 to-rose-300"
                    style={{ width: `${(boosters.colorBomb / initialBoosters.colorBomb) * 100}%` }}
                  />
                </span>
              </button>
              <div
                id="bomb-tooltip"
                role="tooltip"
                className="pointer-events-none absolute right-0 z-10 mt-2 w-full rounded-lg border border-fuchsia-500/40 bg-slate-900/95 px-3 py-2 text-xs text-fuchsia-100 opacity-0 shadow-[0_0_22px_rgba(190,24,93,0.45)] transition group-hover:opacity-100 group-focus-within:opacity-100"
              >
                Detonates the most common gem color. Use wisely—charges are scarce.
              </div>
            </div>
            <button
              type="button"
              onClick={toggleColorblind}
              aria-pressed={colorblindMode}
              className={`rounded-lg border px-4 py-2 font-semibold shadow-[0_0_18px_rgba(15,118,110,0.35)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${colorblindMode
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                : 'border-emerald-500/40 bg-slate-950/60 text-emerald-100/80 hover:text-emerald-100'
                }`}
            >
              {colorblindMode ? 'Disable Colorblind Mode' : 'Enable Colorblind Mode'}
            </button>
          </div>
        </div>
        <div className="field order-1 flex min-w-0 flex-col items-center">
          <div className="relative w-full rounded-3xl border border-cyan-500/20 bg-slate-950/60 p-2 shadow-[0_0_40px_rgba(8,145,178,0.35)] backdrop-blur-lg">
            <LayoutGroup>
              <div className="relative">
                <div
                  className="grid aspect-square w-full gap-1"
                  style={gridStyle}
                  role="group"
                  aria-label="Kali Crush grid"
                  aria-describedby="candy-crush-instructions"
                  onKeyDown={handleGridKeyDown}
                >
                  {board.map((cell, index) => {
                    const gem = getGem(cell.gem);
                    const row = Math.floor(index / BOARD_WIDTH) + 1;
                    const col = (index % BOARD_WIDTH) + 1;
                    const isDisabled = isInteractionDisabled;
                    const hinted = Boolean(hintMove && (hintMove[0] === index || hintMove[1] === index));
                    const isActive = activeIndex === index;
                    return (
                      <motion.button
                        ref={(el) => {
                          gridCellRefs.current[index] = el;
                        }}
                        key={cell.id}
                        type="button"
                        layout={!reducedMotion}
                        data-hint={hinted || undefined}
                        onPointerDown={(event) => startSwipe(event, index)}
                        onPointerUp={endSwipe}
                        onPointerCancel={() => { swipe.current = null; }}
                        aria-pressed={selected === index}
                        tabIndex={isActive ? 0 : -1}
                        draggable={!isDisabled}
                        disabled={isDisabled}
                        onFocus={() => setActiveIndex(index)}
                        onDragStart={(event) => handleDragStart(index, event)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          handleDrop(index);
                        }}
                        onDragEnd={handleDragEnd}
                        onClick={(event) => {
                          if (skipClick.current && event.detail > 0) return;
                          setActiveIndex(index);
                          handleCellClick(index);
                        }}
                        aria-label={`${gem.label} gem at row ${row}, column ${col}`}
                        whileHover={{ scale: isDisabled ? 1 : 1.05 }}
                        whileTap={{ scale: isDisabled ? 1 : 0.92 }}
                        className={`relative flex items-center justify-center overflow-hidden rounded-xl border bg-slate-900/60 transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${selected === index
                          ? 'ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-950'
                          : hinted
                            ? 'ring-2 ring-amber-300/70 ring-offset-2 ring-offset-slate-950'
                            : isActive
                              ? 'border-cyan-300/60'
                              : 'hover:shadow-[0_0_14px_rgba(56,189,248,0.35)]'
                          }`}
                      >
                        <GemSprite cell={cell} gem={gem} colorblindMode={colorblindMode} />
                      </motion.button>
                    );
                  })}
                </div>
                <AnimatePresence>
                  {comboBanner && (
                    <motion.div
                      key={comboBanner.id}
                      initial={{ opacity: 0, y: -24 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -24 }}
                      transition={{ duration: 0.35, ease: 'easeOut' }}
                      className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 rounded-full border border-cyan-400/60 bg-slate-900/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-cyan-100 shadow-[0_0_18px_rgba(14,165,233,0.35)]"
                    >
                      Combo x{comboBanner.chain}! +{comboBanner.points}
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="pointer-events-none absolute inset-0">
                  {particleBursts.map((burst) => (
                    <Fragment key={burst.id}>
                      {burst.positions.map((index, particleIndex) => {
                        const row = Math.floor(index / BOARD_WIDTH);
                        const col = index % BOARD_WIDTH;
                        const gem = getGem(burst.colors[particleIndex] ?? GEM_IDS[0]);
                        const left = `${((col + 0.5) / BOARD_WIDTH) * 100}%`;
                        const top = `${((row + 0.5) / BOARD_WIDTH) * 100}%`;
                        return (
                          <motion.span
                            key={`${burst.id}-${index}`}
                            initial={{ scale: 0, opacity: 0.8 }}
                            animate={{ scale: [0, 1, 0.4], opacity: [0.8, 0.6, 0] }}
                            transition={{ duration: 0.9, ease: 'easeOut', times: [0, 0.4, 1] }}
                            className="absolute h-3 w-3 rounded-full"
                            style={{
                              left,
                              top,
                              transform: 'translate(-50%, -50%)',
                              background: `radial-gradient(circle, ${gem.highlight} 0%, ${gem.accent} 60%, transparent 100%)`,
                              boxShadow: `0 0 12px ${gem.glow}aa`,
                            }}
                          />
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              </div>
            </LayoutGroup>
          </div>
          <p id="candy-crush-instructions" className="sr-only">
            Use arrow keys to move around the grid. Press Enter or Space to select a gem, then press Enter on an adjacent gem to
            swap. Press Escape to clear selection. Press H for a hint, P to pause, M to mute, and R to restart the level.
          </p>
          <p className="text-xs text-cyan-300/70">
            Swap neighbors by swiping, tapping twice, or using arrows and Enter.
          </p>
        </div>
      </div>
      </div>
      <AnimatePresence>
        {showEndScreen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto absolute inset-0 z-20 flex items-start justify-center overflow-y-auto p-2 rounded-3xl bg-slate-950/85 backdrop-blur-xl"
            role="dialog"
            aria-label={levelComplete ? "Level complete" : "Out of moves"}
            aria-modal="true"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 160, damping: 18 }}
              className="my-auto w-full max-w-md rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-slate-900/90 to-slate-950 p-6 text-center text-cyan-100 shadow-[0_0_32px_rgba(8,47,73,0.55)]"
            >
              <h3 className="text-xl font-semibold uppercase tracking-[0.35em] text-cyan-200">
                {levelComplete ? 'Level Secured' : 'Mission Failed'}
              </h3>
              <p className="mt-3 text-sm text-cyan-200/80">
                {levelComplete
                  ? `${score} points in ${moves} ${moves === 1 ? 'move' : 'moves'}. Ready for level ${level + 1}?`
                  : `${score} of ${targetScore} points. Try again with fresh boosters.`}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                {levelComplete ? (
                  <button
                    type="button"
                    onClick={handleNextLevel}
                    className="rounded-xl border border-emerald-400/50 bg-gradient-to-r from-emerald-600/80 via-teal-500/80 to-emerald-400/80 px-4 py-2 font-semibold text-emerald-50 shadow-[0_0_24px_rgba(16,185,129,0.35)] transition hover:from-emerald-500/90 hover:to-teal-400/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                  >
                    Continue to Level {level + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRetryLevel}
                    className="rounded-xl border border-rose-400/50 bg-gradient-to-r from-rose-600/80 via-pink-500/80 to-rose-400/80 px-4 py-2 font-semibold text-rose-50 shadow-[0_0_24px_rgba(244,63,94,0.35)] transition hover:from-rose-500/90 hover:to-pink-400/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                  >
                    Retry Level {level}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-xl border border-cyan-500/40 bg-slate-950/70 px-4 py-2 font-semibold text-cyan-100 shadow-[0_0_18px_rgba(8,47,73,0.45)] transition hover:border-cyan-300/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  Return to Level 1
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <style jsx>{`
        .prism { container: prism / size; background: #0c1a2d; }
        .scroll-area { gap: 9px; padding: 10px; border-radius: 0; background: radial-gradient(ellipse at 28% 0,#1a3856,#091427 78%); }
        .scroll-area :global(.game-overlay) { padding: 4px 6px; border-radius: 10px; background: #14263b; gap: 5px; }
        .scroll-area :global(.game-overlay button) { padding: 5px 12px; border-radius: 7px; font-size: 13px; }
        .play-area { display: grid; justify-content: center; justify-items: center; align-items: start; grid-template-columns: minmax(0,460px); gap: 10px; }
        .panel { width: 100%; gap: 8px; }
        .title { gap: 4px; }
        .title h2 { letter-spacing: .14em; font-size: 17px; line-height: 1.2; color: #a4eeff; }
        .title p { font-size: 13px; color: #bed6ee; }
        .title span { padding: 4px 7px; font-size: 10px; letter-spacing: .09em; box-shadow: none; }
        .stats { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 4px; }
        .stats > div { padding: 5px 2px; background: #12273e; border-radius: 7px; box-shadow: none; text-align: center; }
        .stats > div > div:first-child { letter-spacing: normal; text-transform: none; font-size: 12px; color: #abcde2; white-space: nowrap; }
        .stats > div > div:last-child { font-size: 17px; line-height: 1.2; font-weight: 600; margin: 2px 0 0; }
        .stats > div:nth-child(2), .stats > div:nth-child(5) { border-color: #397e92; background: #183d53; }
        .stats > div:nth-child(2) > div:last-child, .stats > div:nth-child(5) > div:last-child { color: #91fae3; }
        .feed { display: contents; }
        .feed > div:first-child { display: none; }
        .feed > p, .feed > div:last-child { margin: 0; color: #bad5ec; font-size: 12px; letter-spacing: 0; text-transform: none; }
        .feed > p[aria-live] { color: #ffde9c; font-size: 14px; }
        .feed > p:not([aria-live]), .feed > div:last-child { order: 2; }
        .feed > div:last-child { display: flex; gap: 12px; }
        .feed > div:last-child > div { flex: 1; margin: 0; }
        .feed > div:last-child > div > div:first-child { letter-spacing: 0; font-size: 11px; color: #acd4ed; }
        .actions { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 5px; }
        .actions button { background: #203d5a; border: 1px solid #385779; box-shadow: 0 2px #0b1528; padding: 6px 4px; width: 100%; height: 100%;
          font-size: 13px; color: #e6f4ff; border-radius: 8px; min-height: 34px; }
        .actions button:disabled { opacity: .55; }
        .actions button:enabled:hover { filter: brightness(1.2); }
        .actions > button:nth-child(2) { background: #80e4e2; color: #09273b; font-weight: 700; }
        .actions > button:last-child { grid-column: 1/-1; }
        .actions button[aria-pressed=true] { background: #155253; }
        .field { width: 100%; gap: 8px; }
        .field > div { padding: 6px; border-radius: 13px; background: #071527; border-color: #345673; box-shadow: 0 6px 22px #04102066; }
        .field > p:last-child { font-size: 13px; color: #bdd4ed; text-align: center; }
        [role=group] { gap: 3px; touch-action: none; }
        [role=group] :global(button) { padding: 2px; background: #152b45; border: 1px solid #203e5b; border-radius: 16%; touch-action: none; }
        [role=group] :global(button[data-hint]) { outline: 2px solid #ffdf79; background: #604b19; z-index: 1; }
        [role=group] :global(button[aria-pressed=true]) { outline: 2px solid #82efff; background: #215b73; z-index: 1; }
        [role=group] :global(button:focus-visible) { outline: 2px solid white; outline-offset: 1px; }
        @container prism (min-width: 545px) {
          .play-area { grid-template-columns: minmax(240px,min(53cqw,max(240px,100cqh - 95px),540px)) minmax(252px,350px); }
          .field { position: sticky; top: 0; }
        }
        @container prism (min-width: 480px) and (max-height: 345px) {
          .scroll-area { padding: 7px; }
          .play-area { order: -1; grid-template-columns: clamp(160px,100cqh - 16px,46cqw) minmax(230px,405px); }
          .field { position: sticky; top: 0; }
          .field > div { padding: 3px; }
          .panel { gap: 4px; }
        }
        @media (prefers-reduced-motion: no-preference) {
          [role=group] :global(button svg) { animation: settle .23s ease-out; }
          [role=group] :global(button[data-hint] svg) { animation: highlight .45s ease-in-out alternate 3; }
          @keyframes settle { from { transform: translateY(-22%) scale(.85); opacity: .6; } }
          @keyframes highlight { to { transform: scale(.8); } }
        }
      `}</style>
    </div>
  );
};

export default CandyCrush;
