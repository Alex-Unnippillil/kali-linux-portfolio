import React, { useEffect, useMemo, useRef, useState } from 'react';
import GameLayout from './GameLayout';
import usePersistedState from '../../hooks/usePersistedState';
import calculate3BV from '../../games/minesweeper/metrics';
import { serializeBoard, deserializeBoard } from '../../games/minesweeper/save';
import { getDailySeed } from '../../utils/dailySeed';
import analyze from '../../games/minesweeper/solver';
import {
  applyReveal,
  checkWin,
  computeChord,
  computeReveal,
  ensureFirstClickSafe,
  validateConfig,
} from '../../games/minesweeper/logic';
import { generateBoard } from '../../games/minesweeper/generator';

/**
 * Classic Minesweeper implementation.
 * The grid logic is powered by a seeded board generator
 * and renders to a canvas element.
 */

const BASE_CELL_SIZE = 32;
const LONG_PRESS_MS = 350;
const MOVE_CANCEL_PX = 10;

const DIFFICULTIES = {
  beginner: { label: 'Beginner', size: 8, mines: 10 },
  intermediate: { label: 'Intermediate', size: 16, mines: 40 },
  expert: { label: 'Expert', size: 22, mines: 99 },
};

const numberColors = [
  '#7dc9ff', '#60ebc3', '#ffa89d', '#ccaaff',
  '#ffd375', '#a4e9ee', '#f6bdff', '#eaf6ff',
];

// convert string seed to 32-bit number
const hashSeed = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(31, h) + str.charCodeAt(i);
  }
  return h >>> 0;
};

const cloneBoard = (board) =>
  board.map((row) => row.map((cell) => ({ ...cell })));

const parseCssColor = (value) => {
  if (!value) return { r: 0, g: 0, b: 0 };
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    const expanded =
      hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const num = Number.parseInt(expanded, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }
  const match = trimmed.match(/rgba?\(([^)]+)\)/i);
  if (match) {
    const parts = match[1]
      .split(/[\s,/]+/)
      .map((part) => Number.parseFloat(part.trim()))
      .filter((n) => !Number.isNaN(n));
    return { r: parts[0] || 0, g: parts[1] || 0, b: parts[2] || 0 };
  }
  return { r: 0, g: 0, b: 0 };
};

const toRgbaString = (rgb, alpha = 1) =>
  `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;

const MAX_BOARD_SIZE = 64;

// Decode both the legacy object format and compact tuples before replacing a game.
function parseSession(raw) {
  const data = JSON.parse(raw);
  const size = data.board?.length ?? data.config?.size ?? DIFFICULTIES[data.difficulty]?.size;
  if (!Number.isInteger(size) || size < 2 || size > MAX_BOARD_SIZE) throw new Error('Invalid board size');
  const board = data.board && (Array.isArray(data.board[0]?.[0]) ? deserializeBoard(data.board) : data.board);
  if (board && (!Array.isArray(board) || board.some((row) =>
    !Array.isArray(row) || row.length !== size || row.some((cell) =>
      typeof cell?.mine !== 'boolean' || !Number.isInteger(cell.adjacent) || cell.adjacent < 0 || cell.adjacent > 8)))) {
    throw new Error('Invalid cells');
  }
  const mines = board ? board.flat().filter((cell) => cell.mine).length : data.config?.mines;
  if (!Number.isInteger(mines) || mines < 0 || mines >= size * size) throw new Error('Invalid mine count');
  const config = { size, mines };
  const status = !board ? 'ready' : ['won', 'lost'].includes(data.status) ? data.status : 'playing';
  const elapsed = Number.isFinite(data.elapsed) ? Math.max(0, data.elapsed) : 0;
  return {
    board, config, status, elapsed,
    seed: Number.isSafeInteger(data.seed) ? data.seed : 0,
    shareCode: typeof data.shareCode === 'string' ? data.shareCode : '',
    bv: Number.isFinite(data.bv) ? data.bv : 0,
    bvps: Number.isFinite(data.bvps) ? data.bvps : null,
    paused: status === 'playing' && Boolean(data.paused),
    flags: board ? board.flat().filter((cell) => cell.flagged).length : 0,
  };
}

const Minesweeper = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [themeVersion, setThemeVersion] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const revealTimes = useRef(new Map());
  const protectSave = useRef(false);
  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const workerRef = useRef(null);
  const pending = useRef(null);
  const requestIdRef = useRef(0);
  const cancelReveal = () => {
    requestIdRef.current++;
    pending.current?.finish(null);
    workerRef.current?.terminate();
    workerRef.current = null;
    revealTimes.current.clear();
    particlesRef.current = [];
  };

  const [difficulty, setDifficulty] = useState('beginner');
  const [config, setConfig] = useState(DIFFICULTIES.beginner);
  const [board, setBoard] = useState(null);
  const [status, setStatus] = useState('ready');
  const [flagMode, setFlagMode] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [shareCode, setShareCode] = useState('');
  const [startTime, setStartTime] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [bestTimes, setBestTimes] = useState({});
  const [bv, setBV] = useState(0);
  const [bvps, setBVPS] = useState(null);
  const [codeInput, setCodeInput] = useState('');
  const [flags, setFlags] = useState(0);
  const [scoreboard, setScoreboard] = useState({
    beginner: [],
    intermediate: [],
    expert: [],
  });
  const [lastWin, setLastWin] = useState(null);
  const [paused, setPaused] = useState(false);

  const [sound, setSound] = useState(true);
  const [ariaMessage, setAriaMessage] = useState('');
  const prefersReducedMotion = useRef(false);
  const themeRef = useRef({
    surface: '#1f2937',
    surfaceMuted: '#111827',
    surfaceRaised: '#27303f',
    accent: '#0f94d2',
    border: '#0b1621',
    text: '#f5faff',
  });
  const particlesRef = useRef([]);
  const lastFrameRef = useRef(typeof performance !== 'undefined' ? performance.now() : 0);
  const [showRisk, setShowRisk] = usePersistedState(
    'minesweeperAssist',
    false,
  );
  const riskMap = useMemo(() => {
    if (!showRisk || !board) return null;
    return analyze(board).risk;
  }, [board, showRisk]);
  const [useQuestionMarks, setUseQuestionMarks] = usePersistedState(
    'minesweeperQuestion',
    false,
  );
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef(null);
  const previousFocusRef = useRef(null);
  const [hasSave, setHasSave] = useState(false);
  const [facePressed, setFacePressed] = useState(false);
  const [faceBtnDown, setFaceBtnDown] = useState(false);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [cursorVisible, setCursorVisible] = useState(false);
  const cursorId = React.useId();
  const square = board?.[cursor.x]?.[cursor.y];
  const squareLabel = square?.revealed
    ? square.mine ? 'mine' : `${square.adjacent} adjacent ${square.adjacent === 1 ? 'mine' : 'mines'}`
    : square?.flagged ? 'flagged' : square?.question ? 'question mark' : 'covered';
  const effectiveSize = board ? board.length : config.size;
  const canvasSize = effectiveSize * BASE_CELL_SIZE;
  const remainingMines = Math.max(config.mines - flags, 0);
  const currentBest = bestTimes[difficulty] ?? null;
  const leaderboard = scoreboard[difficulty] || [];
  const timeDisplay = elapsed.toFixed(2);
  const bvpsDisplay = bvps !== null ? bvps.toFixed(2) : '--';
  const bestDisplay = currentBest !== null ? currentBest.toFixed(2) : '--';
  const leftDown = useRef(false);
  const rightDown = useRef(false);
  const chorded = useRef(false);
  const touchRef = useRef({
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startTime: 0,
    cellX: 0,
    cellY: 0,
    timerId: null,
    longPressFired: false,
    moved: false,
  });
  const flagAnim = useRef({});
  const [copyToast, setCopyToast] = useState('');

  const clearTouchTimer = () => {
    if (touchRef.current.timerId) {
      window.clearTimeout(touchRef.current.timerId);
      touchRef.current.timerId = null;
    }
  };

  const resetTouchState = () => {
    clearTouchTimer();
    touchRef.current.pointerId = null;
    touchRef.current.longPressFired = false;
    touchRef.current.moved = false;
  };

  const getDifficultyForConfig = (size, mines) =>
    Object.entries(DIFFICULTIES).find(
      ([, value]) => value.size === size && value.mines === mines,
    )?.[0] ?? null;

  const buildShareCode = (seedValue, size, mines, x, y) =>
    `${seedValue.toString(36)}-${size}-${mines}-${x}-${y}`;

  useEffect(() => () => {
    clearTouchTimer();
    cancelReveal();
    audioRef.current?.close().catch(() => {});
    audioRef.current = null;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem('minesweeper-scoreboard');
      if (stored) {
        const parsed = JSON.parse(stored);
        const merged = {
          beginner: [],
          intermediate: [],
          expert: [],
          ...parsed,
        };
        Object.keys(merged).forEach((key) => {
          merged[key] = (merged[key] || [])
            .map((entry) => ({
              ...entry,
              time: typeof entry.time === 'number' ? entry.time : Number(entry.time) || 0,
              date: entry.date || Date.now(),
            }))
            .filter((entry) => entry.time > 0)
            .sort((a, b) => a.time - b.time)
            .slice(0, 5);
        });
        setScoreboard(merged);
        setBestTimes({
          beginner: merged.beginner.length ? merged.beginner[0].time : null,
          intermediate: merged.intermediate.length ? merged.intermediate[0].time : null,
          expert: merged.expert.length ? merged.expert[0].time : null,
        });
      } else {
        const legacy = localStorage.getItem('minesweeper-best-time');
        if (legacy) {
          const timeValue = parseFloat(legacy);
          if (!Number.isNaN(timeValue)) {
            const converted = {
              beginner: [
                { time: timeValue, date: Date.now(), label: 'Legacy Personal Best' },
              ],
              intermediate: [],
              expert: [],
            };
            localStorage.setItem(
              'minesweeper-scoreboard',
              JSON.stringify(converted),
            );
            setScoreboard(converted);
            setBestTimes({ beginner: timeValue, intermediate: null, expert: null });
          }
        }
      }
    } catch (err) {
      console.error('Failed to load Minesweeper scoreboard', err);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const pullTheme = () => {
      const styles = getComputedStyle(root);
      themeRef.current = {
        surface:
          styles.getPropertyValue('--color-surface').trim() || themeRef.current.surface,
        surfaceMuted:
          styles.getPropertyValue('--color-surface-muted').trim() || themeRef.current.surfaceMuted,
        surfaceRaised:
          styles.getPropertyValue('--color-surface-raised').trim() || themeRef.current.surfaceRaised,
        accent:
          styles.getPropertyValue('--color-accent').trim() || themeRef.current.accent,
        border:
          styles.getPropertyValue('--color-border').trim() || themeRef.current.border,
        text:
          styles.getPropertyValue('--color-text').trim() || themeRef.current.text,
      };
    };
    pullTheme();
    if (typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(() => {
        pullTheme();
        setThemeVersion((revision) => revision + 1);
      });
      observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
      return () => observer.disconnect();
    }
    return undefined;
  }, []);

  const loadSaved = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('minesweeper-state');
      if (!saved) return;
      const data = parseSession(saved);
      cancelReveal();
      flagAnim.current = {};
      setCursor({ x: 0, y: 0 });
      setConfig(data.config);
      const level = getDifficultyForConfig(data.config.size, data.config.mines);
      if (level) setDifficulty(level);
      setBoard(data.board || null);
      setHasSave(Boolean(data.board));
      setStatus(data.status);
      setSeed(data.seed);
      setShareCode(data.shareCode);
      setBV(data.bv);
      setBVPS(data.bvps);
      setFlags(data.flags);
      setPaused(data.paused);
      setElapsed(data.elapsed);
      setStartTime(data.status === 'playing' ? Date.now() - data.elapsed * 1000 : null);
    } catch {
      protectSave.current = true;
      setHasSave(false);
      setCopyToast('Save unavailable. Start a new board to play.');
    }
  }, []);

  useEffect(() => {
    loadSaved();
    setHydrated(true);
  }, [loadSaved]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlSeed = params.get('seed');
    if (urlSeed) {
      const num = parseInt(urlSeed, 36);
      if (!Number.isNaN(num)) {
        setSeed(num);
        return;
      }
    }
    let saved;
    try {
      saved = localStorage.getItem('minesweeper-state');
    } catch {
      // A private session can still use the daily board.
    }
    if (saved) {
      try {
        const data = JSON.parse(saved);
        if (Number.isSafeInteger(data.seed)) {
          setSeed(data.seed);
          return;
        }
      } catch {}
    }
    let active = true;
    const generation = requestIdRef.current;
    getDailySeed('minesweeper').then((s) => {
      if (active && generation === requestIdRef.current) setSeed(hashSeed(s));
    }).catch(() => {
      // Keep the local random seed when a daily seed cannot be loaded.
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !hydrated || !window.location.pathname.includes('/minesweeper')) return;
    const params = new URLSearchParams(window.location.search);
    params.set('seed', seed.toString(36));
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}${window.location.hash}`,
    );
  }, [seed, hydrated]);

  useEffect(() => {
    if (status === 'playing' && !paused && startTime != null) {
      const interval = setInterval(() => {
        setElapsed((Date.now() - startTime) / 1000);
      }, 100);
      return () => clearInterval(interval);
    }
  }, [status, startTime, paused]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      prefersReducedMotion.current = media.matches;
      const handler = (e) => (prefersReducedMotion.current = e.matches);
      media.addEventListener('change', handler);
      return () => media.removeEventListener('change', handler);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = canvasSize <= 1024 ? 2 : 1;
    canvas.width = canvasSize * scale;
    canvas.height = canvasSize * scale;
    ctx.scale(scale, scale);

    const defaultCell = {
      revealed: false,
      flagged: false,
      question: false,
      adjacent: 0,
      mine: false,
    };

    const renderFrame = () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const delta = Math.min((now - lastFrameRef.current) / 1000, 0.08);
      lastFrameRef.current = now;

      ctx.clearRect(0, 0, canvasSize, canvasSize);
      const { accent, text } = themeRef.current;
      const cellSize = canvasSize / effectiveSize;
      ctx.font = `700 ${Math.max(12, cellSize * 0.63)}px 'Ubuntu Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let x = 0; x < effectiveSize; x++) {
        for (let y = 0; y < effectiveSize; y++) {
          const target = revealTimes.current.get(x * effectiveSize + y);
          const hidden = target !== undefined && now < target;
          if (!hidden && target !== undefined) revealTimes.current.delete(x * effectiveSize + y);
          const cell = board && !hidden ? board[x][y] : defaultCell;
          const px = y * cellSize;
          const py = x * cellSize;
          const isCursor =
            cursorVisible && cursor.x === x && cursor.y === y;
          const isPressed = isCursor && (leftDown.current || rightDown.current);
          if (cell.revealed) {
            ctx.fillStyle = cell.mine ? '#763545' : '#101e30';
          } else {
            const gradient = ctx.createLinearGradient(px, py, px, py + cellSize);
            gradient.addColorStop(0, isPressed ? '#294b67' : '#47749b');
            gradient.addColorStop(1, isPressed ? '#24405a' : '#274766');
            ctx.fillStyle = gradient;
          }
          ctx.fillRect(px, py, cellSize, cellSize);
          if (!cell.revealed && !isPressed) {
            ctx.fillStyle = '#ffffff23';
            ctx.fillRect(px + 1, py + 1, cellSize - 2, 2);
            ctx.fillStyle = '#07111d55';
            ctx.fillRect(px + 1, py + cellSize - 4, cellSize - 2, 3);
          }
          ctx.strokeStyle = cell.revealed ? '#24374c' : '#0e2036';
          ctx.lineWidth = 1.25;
          ctx.strokeRect(px, py, cellSize, cellSize);

          if (isCursor) {
            ctx.save();
            ctx.fillStyle = toRgbaString(parseCssColor(accent), 0.14);
            ctx.fillRect(px, py, cellSize, cellSize);
            ctx.strokeStyle = accent;
            ctx.lineWidth = Math.max(1, cellSize * 0.08);
            ctx.strokeRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
            ctx.restore();
          }

          const key = `${x},${y}`;
          if (cell.revealed) {
            if (cell.mine) {
              ctx.save();
              ctx.translate(px + cellSize / 2, py + cellSize / 2);
              ctx.strokeStyle = '#ffe4bb';
              ctx.lineWidth = 2.5;
              for (let i = 0; i < 4; i++) {
                const angle = i * Math.PI / 4;
                ctx.beginPath();
                ctx.moveTo(11 * Math.cos(angle), 11 * Math.sin(angle));
                ctx.lineTo(-11 * Math.cos(angle), -11 * Math.sin(angle));
                ctx.stroke();
              }
              ctx.fillStyle = '#fff0c7';
              ctx.beginPath();
              ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (cell.adjacent > 0) {
              ctx.fillStyle = numberColors[cell.adjacent - 1] || text;
              ctx.fillText(cell.adjacent, px + cellSize / 2, py + cellSize / 2);
            }
          } else {
            const anim = flagAnim.current[key];
            if (cell.flagged || anim) {
              let scale = 1;
              if (anim) {
                const t = Math.min((Date.now() - anim.start) / 220, 1);
                scale = anim.dir > 0 ? t : 1 - t;
                if (t >= 1) delete flagAnim.current[key];
              }
              if (cell.flagged || scale > 0) {
                ctx.save();
                ctx.translate(px + cellSize / 2, py + cellSize / 2);
                ctx.scale(scale, scale);
                ctx.fillStyle = '#e1f1ff';
                ctx.fillRect(-2, -10, 2, 20);
                ctx.fillRect(-8, 8, 14, 2);
                ctx.fillStyle = '#ffd33f';
                ctx.beginPath();
                ctx.moveTo(-1, -10);
                ctx.lineTo(11, -5);
                ctx.lineTo(-1, 0);
                ctx.fill();
                ctx.restore();
              }
            } else if (cell.question) {
              ctx.fillStyle = text;
              ctx.fillText('?', px + cellSize / 2, py + cellSize / 2);
            } else if (riskMap?.[x]?.[y] !== undefined) {
              const r = riskMap[x][y];
              if (r > 0) {
                ctx.fillStyle = toRgbaString(
                  { r: 248, g: 113, b: 113 },
                  Math.min(0.45, r * 0.5),
                );
                ctx.fillRect(px, py, cellSize, cellSize);
              }
            }
          }

          if (cell.exploded) {
            ctx.save();
            ctx.fillStyle = 'rgba(248, 113, 113, 0.55)';
            ctx.fillRect(px, py, cellSize, cellSize);
            ctx.fillStyle = '#111827';
            ctx.fillText('💥', px + cellSize / 2, py + cellSize / 2);
            ctx.restore();
          } else if (cell.wrongFlag) {
            ctx.save();
            ctx.fillStyle = 'rgba(248, 113, 113, 0.3)';
            ctx.fillRect(px, py, cellSize, cellSize);
            ctx.fillStyle = '#f87171';
            ctx.fillText('❌', px + cellSize / 2, py + cellSize / 2);
            ctx.restore();
          }
        }
      }

      particlesRef.current = particlesRef.current.filter((particle) => {
        const nextLife = particle.life - delta;
        if (nextLife <= 0) return false;
        particle.life = nextLife;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy += particle.gravity * delta;
        const alpha = Math.max(particle.life / (particle.maxLife || 0.001), 0);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      if (paused && status === 'playing') {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(0, 0, canvasSize, canvasSize);
        ctx.fillStyle = text;
        ctx.font = `${Math.max(16, cellSize)}px 'Ubuntu Mono', monospace`;
        ctx.fillText('Paused', canvasSize / 2, canvasSize / 2);
      }

      if (particlesRef.current.length || revealTimes.current.size || Object.keys(flagAnim.current).length) {
        frame = requestAnimationFrame(renderFrame);
      }
    };

    let frame = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(frame);
  }, [board, status, paused, showRisk, riskMap, cursor, cursorVisible, canvasSize, effectiveSize, themeVersion]);

  useEffect(() => {
    if (!useQuestionMarks && board) {
      const newBoard = cloneBoard(board);
      let changed = false;
      const size = newBoard.length;
      for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
          if (newBoard[x][y].question) {
            newBoard[x][y].question = false;
            changed = true;
          }
        }
      }
      if (changed) setBoard(newBoard);
    }
  }, [useQuestionMarks, board]);

  const serialized = useMemo(() => board ? serializeBoard(board) : null, [board]);
  // Save at whole-second checkpoints while running, and immediately on player actions.
  const checkpoint = paused || status !== 'playing' ? elapsed : Math.floor(elapsed);
  useEffect(() => {
    if (typeof window !== 'undefined' && hydrated && !protectSave.current) {
      try {
        const data = {
          board: serialized,
          status,
          seed,
          shareCode,
          startTime,
          elapsed: checkpoint,
          bv,
          bvps,
          flags,
          paused,
          difficulty,
          config,
        };
        localStorage.setItem('minesweeper-state', JSON.stringify(data));
        setHasSave(!!serialized);
      } catch {}
    }
  }, [serialized, status, seed, shareCode, startTime, checkpoint, bv, bvps, flags, paused, difficulty, config, hydrated]);

  useEffect(() => {
    if (typeof window === 'undefined' || !hydrated) return;
    try {
      localStorage.setItem('minesweeper-scoreboard', JSON.stringify(scoreboard));
    } catch (err) {
      console.error('Failed to persist Minesweeper scoreboard', err);
    }
  }, [scoreboard, hydrated]);

  useEffect(() => {
    if (!copyToast) return;
    const timeout = setTimeout(() => setCopyToast(''), 2400);
    return () => clearTimeout(timeout);
  }, [copyToast]);

  useEffect(() => {
    if (!showSettings) return;
    previousFocusRef.current = document.activeElement;
    const focusTarget =
      settingsRef.current?.querySelector('input, button, select, textarea');
    focusTarget?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setShowSettings(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (previousFocusRef.current?.focus) {
        previousFocusRef.current.focus();
      }
    };
  }, [showSettings]);

  const playSound = (type) => {
    if (!sound || typeof window === 'undefined') return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!audioRef.current) audioRef.current = new Audio();
    } catch {
      return;
    }
    const ctx = audioRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value =
      type === 'boom' ? 120 : type === 'flag' ? 330 : 440;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  };

  const spawnParticles = (x, y, count, palette, velocityRange = 110) => {
    if (prefersReducedMotion.current) return;
    const particles = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = velocityRange * (0.4 + Math.random() * 0.6);
      const lifetime = 0.55 + Math.random() * 0.35;
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: lifetime,
        maxLife: lifetime,
        size: 1.8 + Math.random() * 1.8,
        color: palette[Math.floor(Math.random() * palette.length)],
        gravity: 260,
      };
    });
    particlesRef.current = [...particlesRef.current, ...particles];
  };

  const spawnExplosion = (x, y) => {
    const cx = (y + 0.5) * BASE_CELL_SIZE;
    const cy = (x + 0.5) * BASE_CELL_SIZE;
    spawnParticles(cx, cy, 24, ['#f87171', '#facc15', '#f97316'], 160);
  };

  const spawnFlagBurst = (x, y) => {
    const cx = (y + 0.5) * BASE_CELL_SIZE;
    const cy = (x + 0.5) * BASE_CELL_SIZE;
    spawnParticles(cx, cy, 14, [themeRef.current.accent, '#ffffff'], 90);
  };

  const checkAndHandleWin = (newBoard, started = startTime, code = shareCode, level = difficulty) => {
    if (!checkWin(newBoard)) return;
    const updated = cloneBoard(newBoard);
    let autoFlags = 0;
    updated.forEach((row) => {
      row.forEach((cell) => {
        if (cell.mine) {
          if (!cell.flagged) {
            cell.flagged = true;
          }
          autoFlags += 1;
        } else {
          cell.flagged = false;
        }
        cell.question = false;
        cell.exploded = false;
        cell.wrongFlag = false;
      });
    });
    flagAnim.current = {};
    setBoard(updated);
    setFlags(autoFlags);
    setStatus('won');
    const time = Math.max(0, (Date.now() - started) / 1000);
    setElapsed(time);
    const finalBV = calculate3BV(newBoard);
    setBV(finalBV);
    setBVPS(time > 0 ? finalBV / time : finalBV);
    const entry = {
      time,
      date: Date.now(),
      seed: code || seed.toString(36),
      bv: finalBV,
      difficulty: level,
    };
    // Keep custom boards out of the records for the three standard difficulties.
    if (!level || !getDifficultyForConfig(updated.length, autoFlags)) return;
    setScoreboard((previous) => ({
      ...previous,
      [level]: [...(previous[level] || []), entry]
        .sort((a, b) => a.time - b.time)
        .slice(0, 5),
    }));
    setBestTimes((times) => ({ ...times, [level]: Math.min(times[level] ?? Infinity, time) }));
    setLastWin(currentBest === null || time < currentBest ? entry : null);
  };

  // At most one flood is outstanding. A reset, load or close cancels it
  // without committing a stale board. Blocked workers fall back to the same engine.
  const computeRevealed = (snapshot, starts) => {
    const fallback = () => computeReveal(snapshot, starts);
    if (typeof Worker !== 'function') return Promise.resolve(fallback());
    const id = ++requestIdRef.current;
    return new Promise((resolve) => {
      const finish = (result) => {
        clearTimeout(timer);
        if (pending.current?.id === id) pending.current = null;
        resolve(result);
      };
      const fail = () => {
        if (pending.current?.id !== id) return;
        workerRef.current?.terminate();
        workerRef.current = null;
        finish(fallback());
      };
      const timer = setTimeout(fail, 1200);
      pending.current = { id, finish };
      try {
        const worker = workerRef.current ?? new Worker(new URL('./minesweeper.worker.js', import.meta.url));
        workerRef.current = worker;
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (data?.id === id && pending.current?.id === id) finish(data);
        };
        worker.postMessage({ id, board: snapshot, cells: starts });
      } catch {
        fail();
      }
    });
  };

  const revealWave = async (snapshot, x, y, started, code, level) => {
    const result = await computeRevealed(snapshot, [[x, y]]);
    if (!result) return;
    const { cells } = result;
    // Publish one atomic reveal. The canvas animates by time, independent of refresh rate.
    const updated = applyReveal(snapshot, cells);
    if (!prefersReducedMotion.current) {
      const start = performance.now();
      cells.forEach(([r, c], index) => {
        revealTimes.current.set(r * snapshot.length + c, start + Math.min(450, Math.floor(index / 8) * 16));
      });
    }
    setBoard(updated);
    setAriaMessage(`Revealed ${cells.length} cells`);
    checkAndHandleWin(updated, started, code, level);
  };

  const finalizeLoss = (newBoard, exploded) => {
    const updated = cloneBoard(newBoard);
    revealTimes.current.clear();
    flagAnim.current = {};
    updated.forEach((row, x) => {
      row.forEach((cell, y) => {
        if (cell.mine) {
          cell.revealed = true;
        } else if (cell.flagged) {
          cell.wrongFlag = true;
        }
        cell.question = false;
        cell.exploded = false;
        if (exploded && exploded[0] === x && exploded[1] === y) {
          cell.exploded = true;
        }
      });
    });
    setBoard(updated);
    setStatus('lost');
    const time = (Date.now() - startTime) / 1000;
    setElapsed(time);
    const finalBV = calculate3BV(updated);
    setBV(finalBV);
    setBVPS(time > 0 ? finalBV / time : finalBV);
    playSound('boom');
    if (exploded) {
      spawnExplosion(exploded[0], exploded[1]);
    }
    setAriaMessage('Boom! Game over');
  };

  const startGame = async (x, y, boardSeed = seed, settings = config) => {
    protectSave.current = false;
    cancelReveal();
    flagAnim.current = {};
    const validated = validateConfig(settings.size, settings.mines, { start: [x, y] });
    const generated = generateBoard(boardSeed, { ...validated, startX: x, startY: y });
    const newBoard = ensureFirstClickSafe(generated, [x, y], boardSeed);
    const started = Date.now();
    const code = buildShareCode(boardSeed, validated.size, validated.mines, x, y);
    const level = getDifficultyForConfig(validated.size, validated.mines);
    if (level) setDifficulty(level);
    setConfig(validated);
    setBoard(newBoard);
    setStatus('playing');
    setStartTime(started);
    setElapsed(0);
    setShareCode(code);
    setBV(calculate3BV(newBoard));
    setBVPS(null);
    setFlags(0);
    setPaused(false);
    setLastWin(null);
    await revealWave(newBoard, x, y, started, code, level);
  };

  const handleClick = (x, y) => {
    if (status === 'lost' || status === 'won' || paused || pending.current) return;
    if (!board) {
      void startGame(x, y);
      playSound('reveal');
      return;
    }
    const cell = board[x]?.[y];
    if (!cell || cell.flagged) return;
    if (cell.revealed) {
      handleChord(x, y);
    } else if (cell.mine) {
      finalizeLoss(board, [x, y]);
    } else {
      playSound('reveal');
      if (cell.adjacent === 0) {
        void revealWave(board, x, y);
      } else {
        const updated = applyReveal(board, [[x, y]]);
        setAriaMessage(`Revealed cell at row ${x + 1}, column ${y + 1}`);
        setBoard(updated);
        checkAndHandleWin(updated);
      }
    }
  };

  const toggleFlag = (x, y) => {
    if (status !== 'playing' || paused || pending.current || !board?.[x]?.[y]) return;
    const newBoard = cloneBoard(board);
    const cell = newBoard[x][y];
    if (cell.revealed) return;

    if (cell.flagged) {
      cell.flagged = false;
      setFlags((f) => f - 1);
      flagAnim.current[`${x},${y}`] = { start: Date.now(), dir: -1 };
      if (useQuestionMarks) {
        cell.question = true;
        setAriaMessage(
          `Question marked cell at row ${x + 1}, column ${y + 1}`,
        );
      } else {
        setAriaMessage(
          `Unflagged cell at row ${x + 1}, column ${y + 1}`,
        );
      }
    } else if (cell.question) {
      cell.question = false;
      setAriaMessage(
        `Cleared mark at row ${x + 1}, column ${y + 1}`,
      );
    } else {
      cell.flagged = true;
      setFlags((f) => f + 1);
      flagAnim.current[`${x},${y}`] = { start: Date.now(), dir: 1 };
      setAriaMessage(
        `Flagged cell at row ${x + 1}, column ${y + 1}`,
      );
      spawnFlagBurst(x, y);
    }

    setBoard(newBoard);
    playSound('flag');
  };

  const handleChord = (x, y) => {
    if (status !== 'playing' || paused || pending.current || !board?.[x]?.[y]) return;
    const result = computeChord(board, x, y);
    if (!result) return;
    const { hit, cells } = result;
    const updated = applyReveal(board, cells);
    setBoard(updated);
    if (hit) {
      finalizeLoss(updated, cells.find(([r, c]) => board[r][c].mine));
      return;
    }
    checkAndHandleWin(updated);
  };

  const getCellFromClientPoint = (clientX, clientY) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const cellWidth = rect.width / effectiveSize;
    const cellHeight = rect.height / effectiveSize;
    const y = Math.min(
      effectiveSize - 1,
      Math.max(0, Math.floor((clientX - rect.left) / cellWidth)),
    );
    const x = Math.min(
      effectiveSize - 1,
      Math.max(0, Math.floor((clientY - rect.top) / cellHeight)),
    );
    return { x, y };
  };

  const handlePointerDown = (e) => {
    const { x, y } = getCellFromClientPoint(e.clientX, e.clientY);
    canvasRef.current?.focus();
    setCursor({ x, y });
    setCursorVisible(true);
    setFacePressed(true);

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      canvasRef.current?.setPointerCapture?.(e.pointerId);
      resetTouchState();
      touchRef.current.pointerId = e.pointerId;
      touchRef.current.startClientX = e.clientX;
      touchRef.current.startClientY = e.clientY;
      touchRef.current.startTime = Date.now();
      touchRef.current.cellX = x;
      touchRef.current.cellY = y;
      if (status !== 'playing' || paused) return;
      touchRef.current.timerId = window.setTimeout(() => {
        touchRef.current.longPressFired = true;
        toggleFlag(touchRef.current.cellX, touchRef.current.cellY);
      }, LONG_PRESS_MS);
      return;
    }

    if (e.button === 0) {
      leftDown.current = true;
    } else if (e.button === 2) {
      rightDown.current = true;
      e.preventDefault();
    } else if (e.button === 1) {
      handleChord(x, y);
    }
  };

  const primaryAction = (x, y) => {
    if (flagMode && status === 'playing') toggleFlag(x, y);
    else handleClick(x, y);
  };

  const handlePointerUp = (e) => {
    const { x, y } = getCellFromClientPoint(e.clientX, e.clientY);
    setCursor({ x, y });
    setFacePressed(false);

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (touchRef.current.pointerId !== e.pointerId) return;
      const didLongPress = touchRef.current.longPressFired;
      const moved = touchRef.current.moved;
      resetTouchState();
      if (!didLongPress && !moved) {
        primaryAction(x, y);
      }
      return;
    }

    if (e.button === 0) {
      if (rightDown.current) {
        handleChord(x, y);
        rightDown.current = false;
        chorded.current = true;
      } else if (!chorded.current) {
        primaryAction(x, y);
      }
      leftDown.current = false;
    } else if (e.button === 2) {
      if (leftDown.current) {
        handleChord(x, y);
        leftDown.current = false;
        chorded.current = true;
      } else if (!chorded.current) {
        toggleFlag(x, y);
      }
      rightDown.current = false;
    }
    if (!leftDown.current && !rightDown.current) chorded.current = false;
  };

  const handlePointerMove = (e) => {
    const { x, y } = getCellFromClientPoint(e.clientX, e.clientY);
    if (x !== cursor.x || y !== cursor.y) setCursor({ x, y });
    setCursorVisible(true);

    if (
      (e.pointerType === 'touch' || e.pointerType === 'pen') &&
      touchRef.current.pointerId === e.pointerId &&
      !touchRef.current.longPressFired
    ) {
      const dx = e.clientX - touchRef.current.startClientX;
      const dy = e.clientY - touchRef.current.startClientY;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearTouchTimer();
        touchRef.current.moved = true;
      }
    }
  };

  const handlePointerLeave = (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (touchRef.current.pointerId === e.pointerId) {
        resetTouchState();
      }
    }
    leftDown.current = false;
    rightDown.current = false;
    chorded.current = false;
    setCursorVisible(false);
    setFacePressed(false);
  };

  const handlePointerCancel = (e) => {
    if (
      (e.pointerType === 'touch' || e.pointerType === 'pen') &&
      touchRef.current.pointerId === e.pointerId
    ) {
      resetTouchState();
    }
    leftDown.current = false;
    rightDown.current = false;
    chorded.current = false;
    setFacePressed(false);
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    if (e.clientX === 0 && e.clientY === 0) {
      toggleFlag(cursor.x, cursor.y);
    }
  };

  const handleKeyDown = (e) => {
    if (!isFocused || overlayOpen || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'arrowup') {
      e.preventDefault();
      setCursor((c) => ({ x: Math.max(0, c.x - 1), y: c.y }));
      setCursorVisible(true);
    } else if (key === 'arrowdown') {
      e.preventDefault();
      setCursor((c) => ({ x: Math.min(effectiveSize - 1, c.x + 1), y: c.y }));
      setCursorVisible(true);
    } else if (key === 'arrowleft') {
      e.preventDefault();
      setCursor((c) => ({ x: c.x, y: Math.max(0, c.y - 1) }));
      setCursorVisible(true);
    } else if (key === 'arrowright') {
      e.preventDefault();
      setCursor((c) => ({ x: c.x, y: Math.min(effectiveSize - 1, c.y + 1) }));
      setCursorVisible(true);
    } else if (key === 'f') {
      e.preventDefault();
      toggleFlag(cursor.x, cursor.y);
    } else if (key === ' ' || key === 'enter') {
      e.preventDefault();
      handleClick(cursor.x, cursor.y);
    } else if (key === 'contextmenu' || (key === 'f10' && e.shiftKey)) {
      e.preventDefault();
      toggleFlag(cursor.x, cursor.y);
    } else if (key === 'p') {
      e.preventDefault();
      togglePause();
    } else if (key === 'n') {
      e.preventDefault();
      reset();
    } else if (key === 'escape' && showSettings) {
      e.preventDefault();
      setShowSettings(false);
    }
  };

  const reset = () => {
    setFlagMode(false);
    protectSave.current = false;
    cancelReveal();
    flagAnim.current = {};
    setBoard(null);
    setStatus('ready');
    setSeed(Math.floor(Math.random() * 2 ** 31));
    setShareCode('');
    setStartTime(null);
    setElapsed(0);
    setBV(0);
    setBVPS(null);
    setCodeInput('');
    setFlags(0);
    setPaused(false);
    setAriaMessage('');
    setFacePressed(false);
    setFaceBtnDown(false);
    setCursor({ x: 0, y: 0 });
    setCursorVisible(false);
    setLastWin(null);
  };

  const copyCode = async () => {
    if (!shareCode) return;
    let message;
    try {
      await navigator.clipboard.writeText(shareCode);
      message = 'Share code copied to clipboard.';
    } catch {
      message = 'Unable to copy share code.';
    }
    setCopyToast(message);
    setAriaMessage(message);
  };

  const loadFromCode = () => {
    const parts = codeInput.trim().split('-');
    const boardSeed = parseInt(parts[0], 36);
    const full = parts.length === 5;
    const size = full ? Number(parts[1]) : config.size;
    const mines = full ? Number(parts[2]) : config.mines;
    const x = Number(parts[full ? 3 : 1]);
    const y = Number(parts[full ? 4 : 2]);
    const validStart = x >= 0 && y >= 0 && x < size && y < size;
    if (![1, 3, 5].includes(parts.length) || !/^[a-z0-9]+$/i.test(parts[0]) ||
        !Number.isSafeInteger(boardSeed) || parts.slice(1).some((value) => !/^\d+$/.test(value)) ||
        size < 2 || size > MAX_BOARD_SIZE || (parts.length !== 1 &&
          (!validStart || validateConfig(size, mines, { start: [x, y] }).mines !== mines))) {
      setCopyToast('Invalid board code. Check the seed, board size, mines and starting cell.');
      setAriaMessage('Invalid board code');
      return;
    }
    reset();
    setSeed(boardSeed);
    if (parts.length > 1) void startGame(x, y, boardSeed, { size, mines });
  };

  const togglePause = () => {
    if (status !== 'playing') return;
    if (!paused) {
      setPaused(true);
      setElapsed(Math.max(0, (Date.now() - startTime) / 1000));
    } else {
      setPaused(false);
      setStartTime(Date.now() - elapsed * 1000);
    }
  };

  const toggleSound = () => setSound((s) => !s);

  const handleDifficultySelect = (key) => {
    if (!DIFFICULTIES[key]) return;
    setDifficulty(key);
    setConfig(DIFFICULTIES[key]);
    reset();
  };

  const face =
    status === 'won'
      ? '😎'
      : status === 'lost'
      ? '😵'
      : facePressed
      ? '😮'
      : '🙂';

  return (
    <GameLayout gameId="minesweeper" isFocused={isFocused} onOverlayChange={setOverlayOpen}>
      <div className="mines relative h-full w-full">
        <div className="viewport h-full overflow-auto">
          <div className="sweeper">
            <div className="stats">
              <div className="flex items-center gap-3">
                <button
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border text-2xl shadow-inner transition active:translate-y-[1px] ${faceBtnDown
                      ? 'border-[color:var(--color-accent)] bg-[color:var(--color-surface)]'
                      : 'border-[color:var(--color-border)] bg-[color:var(--color-surface-muted)] hover:bg-[color:var(--color-surface)]'
                  }`}
                  onMouseDown={() => {
                    setFaceBtnDown(true);
                    setFacePressed(true);
                  }}
                  onMouseUp={() => {
                    setFaceBtnDown(false);
                    setFacePressed(false);
                  }}
                  onClick={reset}
                  onMouseLeave={() => {
                    setFaceBtnDown(false);
                    setFacePressed(false);
                  }}
                  aria-label="Reset game"
                >
                  {face}
                </button>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm font-mono text-[color:var(--kali-text-subtle)]">
                  <div className="flex items-center gap-2">
                    <span className="text-[color:var(--color-accent)]">⏱</span>
                    <span>{timeDisplay}s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[color:var(--color-accent)]">🏁</span>
                    <span>{bvpsDisplay === '--' ? '--' : `${bvpsDisplay}`}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[color:var(--color-accent)]">🧨</span>
                    <span>{remainingMines}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[color:var(--color-accent)]">⭐</span>
                    <span>{bestDisplay}s</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="levels">
              {Object.entries(DIFFICULTIES).map(([key, value]) => (
                <button
                  key={key}
                  onClick={() => handleDifficultySelect(key)}
                  aria-pressed={difficulty === key}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)] ${
                    difficulty === key
                      ? 'border-transparent bg-[color:var(--color-accent)] text-[color:var(--color-inverse)] shadow-sm'
                      : 'border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--kali-text-subtle)] hover:bg-[color:var(--color-surface-muted)]'
                  }`}
                >
                  {value.label}
                </button>
              ))}
            </div>
            <div className="board">
              <span id={cursorId} className="sr-only" aria-live="polite" aria-atomic="true">
                {cursorVisible && `Row ${cursor.x + 1}, column ${cursor.y + 1}, ${squareLabel}.`}
              </span>
              <canvas
                ref={canvasRef}
                width={canvasSize}
                height={canvasSize}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                onPointerCancel={handlePointerCancel}
                onContextMenu={handleContextMenu}
                tabIndex={0}
                onKeyDown={handleKeyDown}
                aria-label="Minesweeper grid"
                aria-describedby={cursorId}
                onFocus={() => setCursorVisible(true)}
                className="w-full max-w-[min(100%,520px)] rounded-xl bg-[color:var(--color-surface)] shadow-inner focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--color-focus-ring)]"
                style={{
                  aspectRatio: '1 / 1',
                  touchAction: 'none',
                  userSelect: 'none',
                  WebkitTouchCallout: 'none',
                }}
              />
            </div>
            <div className="actions">
              <button
                type="button"
                disabled={status !== 'playing' || paused}
                aria-pressed={flagMode}
                onClick={() => setFlagMode((v) => !v)}
              >
                Flag mode
              </button>
              {hasSave && (
                <button
                  onClick={loadSaved}
                  className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text-subtle)] transition hover:bg-[color:var(--color-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                >
                  Load save
                </button>
              )}
              <button
                disabled={status !== 'playing'}
                onClick={togglePause}
                className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text-subtle)] transition hover:bg-[color:var(--color-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
              >
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button
                onClick={toggleSound}
                className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--kali-text-subtle)] transition hover:bg-[color:var(--color-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
              >
                {sound ? 'Sound on' : 'Sound off'}
              </button>
              <button
                onClick={() => setShowSettings(true)}
                className="rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--color-accent)] transition hover:bg-[color:var(--color-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
              >
                Settings
              </button>
            </div>
            <p role="status" className="message" data-stage={status}>
              {status === 'ready'
                ? 'Click or press Enter on any tile to begin.'
                : status === 'playing'
                ? paused
                  ? 'Game paused.'
                  : flagMode ? 'Tap a tile to mark it. Turn off Flag mode to reveal.' : 'Tap to reveal. Hold, right-click, or press F to flag.'
                : status === 'won'
                ? `Victory! 3BV ${bv} in ${timeDisplay}s.`
                : `Boom! Game over. 3BV ${bv}.`}
            </p>
            <div className="seeds">
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-[color:var(--color-surface-muted)] px-2 py-1 font-semibold uppercase tracking-wide text-[color:var(--color-accent)]">
                  Seed
                </span>
                <code className="rounded bg-[color:var(--color-surface)] px-2 py-1 font-mono text-[color:var(--kali-text)]">
                  {seed.toString(36)}
                </code>
                {shareCode && (
                  <button
                    onClick={copyCode}
                    className="rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--color-accent)] transition hover:bg-[color:var(--color-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                  >
                    Copy share
                  </button>
                )}
                {copyToast && (
                  <span className="rounded-full bg-[color:var(--color-surface-muted)] px-2 py-1 text-xs text-[color:var(--kali-text-subtle)]">
                    {copyToast}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <label
                  htmlFor="minesweeper-share-input"
                  className="font-medium text-[color:var(--kali-text-subtle)]"
                >
                  Load seed or code
                </label>
                <input
                  id="minesweeper-share-input"
                  className="min-w-[160px] flex-1 rounded-lg border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-1.5 font-mono text-[color:var(--color-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="seed-size-mines-x-y" aria-label="Load seed or code"
                />
                <button
                  onClick={loadFromCode}
                  className="rounded-lg bg-[color:var(--color-accent)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--color-inverse)] shadow-sm transition hover:bg-[color:color-mix(in_srgb,var(--color-accent)_88%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                >
                  Load
                </button>
              </div>
            </div>
            <aside className="space-y-4">
              <div className="rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-raised)] p-4 shadow-lg shadow-black/20">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-[color:var(--kali-text-subtle)]">
                    Leaderboard
                  </h3>
                  <span className="rounded-full bg-[color:var(--color-surface-muted)] px-2 py-0.5 text-xs font-mono text-[color:var(--color-accent)]">
                    {DIFFICULTIES[difficulty].label}
                  </span>
                </div>
                {lastWin && lastWin.difficulty === difficulty && (
                  <div className="mt-3 rounded-lg border border-[color:var(--color-accent)] bg-[color:color-mix(in_srgb,var(--color-accent)_18%,transparent)] px-3 py-2 text-xs text-[color:var(--color-text)]">
                    <strong className="font-semibold">New record:</strong> {lastWin.time.toFixed(2)}s on seed {lastWin.seed}
                  </div>
                )}
                {leaderboard.length ? (
                  <ol className="mt-3 space-y-2 text-sm font-mono">
                    {leaderboard.map((entry, index) => {
                      const isNew =
                        lastWin &&
                        lastWin.difficulty === difficulty &&
                        entry.time === lastWin.time &&
                        entry.seed === lastWin.seed;
                      return (
                        <li
                          key={`${entry.seed}-${entry.time}-${entry.date}`}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition ${
                            isNew
                              ? 'border-[color:var(--color-accent)] bg-[color:color-mix(in_srgb,var(--color-accent)_18%,transparent)] text-[color:var(--color-text)]'
                              : 'border-transparent bg-[color:var(--color-surface)] text-[color:var(--kali-text-subtle)]'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span className="text-[color:var(--color-accent)]">#{index + 1}</span>
                            <span>{entry.time.toFixed(2)}s</span>
                          </span>
                          <span className="text-xs text-[color:var(--kali-text-faint)]">
                            {new Date(entry.date).toLocaleDateString()}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-[color:var(--kali-text-faint)]">
                    Sweep the board to earn a spot on the leaderboard.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </div>
        {showSettings && (
          <div className="absolute inset-0 z-30 flex items-start justify-center overflow-auto p-2 bg-[color:rgba(7,12,18,0.78)] backdrop-blur-sm">
            <div
              ref={settingsRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="minesweeper-settings-title"
              className="my-auto w-full max-w-sm space-y-4 rounded-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface-raised)] p-5 text-sm shadow-xl shadow-black/30"
            >
              <h2
                id="minesweeper-settings-title"
                className="text-center text-base font-semibold text-[color:var(--kali-text)]"
              >
                Game settings
              </h2>
              <label className="flex items-center justify-between gap-3 text-[color:var(--kali-text-subtle)]">
                <span>Enable question marks</span>
                <input
                  type="checkbox"
                  checked={useQuestionMarks} aria-label="Enable question marks"
                  onChange={(e) => setUseQuestionMarks(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-[color:var(--kali-text-subtle)]">
                <span>Show solver assist</span>
                <input
                  type="checkbox"
                  checked={showRisk} aria-label="Show solver assist"
                  onChange={(e) => setShowRisk(e.target.checked)}
                />
              </label>
              <button
                onClick={() => setShowSettings(false)}
                className="w-full rounded-lg bg-[color:var(--color-accent)] px-3 py-2 text-sm font-semibold uppercase tracking-wide text-[color:var(--color-inverse)] shadow-sm transition hover:bg-[color:color-mix(in_srgb,var(--color-accent)_88%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
              >
                Close
              </button>
            </div>
          </div>
        )}
        <div aria-live="polite" className="sr-only">
          {ariaMessage}
        </div>
        <style jsx>{`
          .mines { container: mines / size; background: radial-gradient(ellipse at top left,#183652,#091523 72%); color: #e9f7ff; }
          .sweeper {
            display: grid; justify-content: center; align-content: start; align-items: start; padding: 12px; gap: 10px 16px;
            grid-template-columns: minmax(0,460px);
            grid-template-areas: "stats" "levels" "field" "actions" "message" "seeds" "scores";
          }
          .board { grid-area: field; min-width: 0; align-self: start; }
          .board canvas { display: block; width: 100%; max-width: none; border-radius: 10px; cursor: crosshair;
            box-shadow: 0 0 0 2px #091326, 0 6px 15px #030d1e77; }
          .stats { grid-area: stats; }
          .stats > div { justify-content: center; }
          .stats .grid { color: #cde3f2; flex-grow: 1; }
          .stats button { width: 45px; height: 45px; background: #223b55; border-color: #395978; }
          .levels, .actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: center; gap: 5px; }
          .levels { grid-area: levels; }
          .actions { grid-area: actions; }
          .levels button, .actions button, .seeds button {
            padding: 5px 7px; margin: 0; border: 1px solid #375473; border-radius: 8px; font-size: 13px;
            color: #e5f4ff; background: #223c57; letter-spacing: normal; text-transform: none; min-height: 35px; font-weight: 600;
          }
          .levels button, .actions button { flex: auto; }
          .levels button[aria-pressed=true], .seeds button:last-child { background: #82dcff; color: #091a2b; }
          .actions button[aria-pressed=true] { background: #ffd765; color: #342700; }
          button:enabled:hover { filter: brightness(1.16); }
          button:disabled { opacity: .6; }
          .message { grid-area: message; font-size: 14px; text-align: center; color: #b7d0e5; }
          .message[data-stage=won] { color: #74f4c9; font-weight: 700; }
          .message[data-stage=lost] { color: #ffb7ac; font-weight: 700; }
          .seeds { grid-area: seeds; border-top: 1px solid #ffffff22; }
          .seeds > div { margin-top: 8px; gap: 6px; }
          .seeds label { width: 100%; color: #c1d4ec; }
          .seeds input { min-width: 0; padding: 7px; font-size: 13px; color: #e9f7ff; background: #132a42; border-color: #36536e; }
          aside { grid-area: scores; }
          aside > div { padding: 10px; background: #102036; border-color: #294766; }
          aside h3, aside p { color: #b5d0e9; }
          @container mines (min-width: 545px) {
            .sweeper {
              grid-template-columns: minmax(230px,min(56cqw,max(240px,100cqh - 24px),640px)) minmax(222px,344px);
              grid-template-areas: "field stats" "field levels" "field actions" "field message" "field seeds" "field scores";
            }
            .board { position: sticky; top: 12px; }
          }
          @container mines (min-width: 460px) and (max-height: 300px) {
            .sweeper { grid-template-columns: clamp(146px,100cqh - 16px,46cqw) minmax(212px,370px); padding: 8px; gap: 6px 12px;
              grid-template-areas: "field stats" "field levels" "field actions" "field message" "field seeds" "field scores"; }
            .board { position: sticky; top: 8px; }
          }
        `}</style>
      </div>
    </GameLayout>
  );

};

export default Minesweeper;
