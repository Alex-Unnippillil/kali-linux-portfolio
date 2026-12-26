import arcadeCss from './compactArcade.module.css';
import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from 'react';
import GameLayout from './GameLayout';
import useGameControls from './useGameControls';
import { useSaveSlots, useGameLoop } from './Games/common';
import useGameHaptics from '../../hooks/useGameHaptics';
import usePersistentState from '../../hooks/usePersistentState';
import useCanvasResize from '../../hooks/useCanvasResize';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import {
  GRID_SIZE,
  createInitialState,
  createOpenBoard,
  stepSnake,
} from '../../apps/snake';
import seedrandom from 'seedrandom';

const CELL_SIZE = 16; // pixels
const DEFAULT_SPEED = 120; // ms per move
const MAX_QUEUE = 3;
const BOARD_SIZE = GRID_SIZE * CELL_SIZE;
const SKINS = {
  classic: {
    label: 'Neon Classic',
    background: ['#020617', '#0f172a', '#1e293b'],
    snake: {
      head: '#4ade80',
      mid: '#22c55e',
      tail: '#14532d',
    },
    colorblindSnake: {
      head: '#facc15',
      mid: '#fbbf24',
      tail: '#b45309',
    },
    food: '#fb7185',
    colorblindFood: '#60a5fa',
    particles: '#f97316',
    milestone: '#fde047',
    gridAccent: 'rgba(45,212,191,0.25)',
  },
  midnight: {
    label: 'Midnight Alloy',
    background: ['#020617', '#111827', '#0f172a'],
    snake: {
      head: '#38bdf8',
      mid: '#0ea5e9',
      tail: '#075985',
    },
    colorblindSnake: {
      head: '#f97316',
      mid: '#ea580c',
      tail: '#9a3412',
    },
    food: '#facc15',
    colorblindFood: '#f472b6',
    particles: '#38bdf8',
    milestone: '#a78bfa',
    gridAccent: 'rgba(56,189,248,0.22)',
  },
  dusk: {
    label: 'Solar Dusk',
    background: ['#111827', '#1f2937', '#0f172a'],
    snake: {
      head: '#f87171',
      mid: '#f97316',
      tail: '#b45309',
    },
    colorblindSnake: {
      head: '#34d399',
      mid: '#22c55e',
      tail: '#166534',
    },
    food: '#38bdf8',
    colorblindFood: '#a855f7',
    particles: '#fbbf24',
    milestone: '#f472b6',
    gridAccent: 'rgba(248,113,113,0.2)',
  },
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const hexToRgb = (hex) => {
  const clean = hex.replace('#', '');
  const bigint = parseInt(clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
};

const hexToRgba = (hex, alpha) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const rgbToHex = ({ r, g, b }) =>
  `#${[r, g, b]
    .map((val) => {
      const clamped = clamp(Math.round(val), 0, 255);
      return clamped.toString(16).padStart(2, '0');
    })
    .join('')}`;

const lerpColor = (a, b, t) => {
  const colorA = hexToRgb(a);
  const colorB = hexToRgb(b);
  return rgbToHex({
    r: colorA.r + (colorB.r - colorA.r) * t,
    g: colorA.g + (colorB.g - colorA.g) * t,
    b: colorA.b + (colorB.b - colorA.b) * t,
  });
};

const Snake = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const isTouch = useIsTouchDevice();
  const canvasRef = useCanvasResize(GRID_SIZE * CELL_SIZE, GRID_SIZE * CELL_SIZE);
  const ctxRef = useRef(null);
  const particlesRef = useRef([]);
  const milestoneTimeoutRef = useRef(null);
  const [obstaclePack] = usePersistentState(
    'snake:obstacles',
    [],
    (v) => Array.isArray(v),
  );
  const [obstaclesEnabled, setObstaclesEnabled] = usePersistentState(
    'snake:obstaclesEnabled',
    true,
    (v) => typeof v === 'boolean',
  );
  const makeSeed = useCallback(
    () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    [],
  );
  const randomRef = useRef(null);
  const buildInitialState = useCallback(
    (seed, settings = { openBoard: true }) => {
      const nextSeed = seed || makeSeed();
      randomRef.current = seedrandom(nextSeed);
      const obstaclesActive =
        settings.obstaclesEnabled ?? obstaclesEnabled;
      const obstacleSource = settings.obstaclePack ?? obstaclePack;
      const createBoard = settings.openBoard ? createOpenBoard : createInitialState;
      return createBoard({
        obstacles:
          obstaclesActive && obstacleSource.length ? obstacleSource : [],
        obstacleCount:
          obstaclesActive && !obstacleSource.length ? 5 : 0,
        random: randomRef.current,
      });
    },
    [obstaclePack, obstaclesEnabled, makeSeed],
  );
  const seedRef = useRef('');
  const initialStateRef = useRef(null);
  if (!initialStateRef.current) {
    seedRef.current = makeSeed();
    initialStateRef.current = buildInitialState(seedRef.current);
  }
  const snakeRef = useRef(
    initialStateRef.current.snake.map((seg) => ({ ...seg, scale: 1 })),
  );
  const foodRef = useRef({ ...initialStateRef.current.food });
  const obstaclesRef = useRef(
    initialStateRef.current.obstacles.map((o) => ({ ...o })),
  );
  const dirRef = useRef({ x: 1, y: 0 });
  const moveQueueRef = useRef([]);
  const accumulatorRef = useRef(0);
  const runningRef = useRef(true);
  const scoreRef = useRef(0);
  const audioCtx = useRef(null);
  useEffect(() => () => { audioCtx.current?.close?.(); }, []);
  const haptics = useGameHaptics();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [running, setRunning] = useState(true);
  const [waiting, setWaiting] = useState(true);
  const [wrap, setWrap] = usePersistentState(
    'snake:wrap',
    false,
    (v) => typeof v === 'boolean',
  );
  const [skinId, setSkinId] = usePersistentState(
    'snake:skin',
    'classic',
    (v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(SKINS, v),
  );
  const [colorblindMode, setColorblindMode] = usePersistentState(
    'snake:colorblind',
    false,
    (v) => typeof v === 'boolean',
  );
  const [sound, setSound] = usePersistentState(
    'snake:sound',
    true,
    (v) => typeof v === 'boolean',
  );
  const [baseSpeed, setBaseSpeed] = usePersistentState(
    'snake:baseSpeed',
    DEFAULT_SPEED,
    (v) => Number.isFinite(v) && v >= 50 && v <= 300,
  );
  const [speed, setSpeed] = useState(baseSpeed);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [highScore, setHighScore] = usePersistentState(
    'snake:highScore',
    0,
    (v) => typeof v === 'number',
  );
  const speedRef = useRef(baseSpeed);
  const {
    save: saveReplay,
    load: loadReplay,
    list: listReplays,
    remove: removeReplay,
  } = useSaveSlots('snake-replay');
  const [selectedReplay, setSelectedReplay] = useState('');
  const [touchPreference, setShowTouchControls] = usePersistentState(
    'snake:touchControls',
    null,
    (v) => v === null || typeof v === 'boolean',
  );
  const showTouchControls = touchPreference ?? isTouch;
  const [lastReplayName, setLastReplayName] = usePersistentState(
    'snake:lastReplay',
    '',
    (v) => typeof v === 'string',
  );
  const playingRef = useRef(false);
  const focusPausedRef = useRef(false);
  const replayModeRef = useRef('inputs');
  const legacyPlaybackRef = useRef([]);
  const legacyPlaybackIndexRef = useRef(0);
  const replayInputsRef = useRef([]);
  const replayIndexRef = useRef(0);
  const inputLogRef = useRef([]);
  const stepCountRef = useRef(0);
  const [milestoneFlash, setMilestoneFlash] = useState(false);
  const [reducedMotionPaused, setReducedMotionPaused] = useState(false);
  const [lastCollision, setLastCollision] = useState(null);
  const expectedEndRef = useRef(null);
  const [replayResult, setReplayResult] = useState('');

  const collisionMessage = useMemo(() => {
    switch (lastCollision) {
      case 'wall':
        return 'You hit the wall.';
      case 'self':
        return 'You ran into yourself.';
      case 'obstacle':
        return 'You hit an obstacle.';
      default:
        return 'Collision.';
    }
  }, [lastCollision]);

  const skinConfig = useMemo(() => {
    const base = SKINS[skinId] || SKINS.classic;
    const snakePalette = colorblindMode
      ? base.colorblindSnake || base.snake
      : base.snake;
    return {
      ...base,
      snakePalette,
      foodColor: colorblindMode ? base.colorblindFood || base.food : base.food,
    };
  }, [skinId, colorblindMode]);

  const triggerMilestoneFlash = useCallback(() => {
    if (prefersReducedMotion) return;
    setMilestoneFlash(true);
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
    }
    milestoneTimeoutRef.current = setTimeout(() => {
      setMilestoneFlash(false);
      milestoneTimeoutRef.current = null;
    }, 900);
  }, [prefersReducedMotion]);

  const spawnParticles = useCallback(
    (position, { milestone = false } = {}) => {
      if (prefersReducedMotion) return;
      const count = milestone ? 56 : 28;
      const spread = milestone ? 2.6 : 1.6;
      const centerX = position.x * CELL_SIZE + CELL_SIZE / 2;
      const centerY = position.y * CELL_SIZE + CELL_SIZE / 2;
      const color = milestone ? skinConfig.milestone : skinConfig.particles;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * Math.PI * 0.25;
        const speed = (Math.random() * 0.5 + 0.4) * spread;
        particlesRef.current.push({
          x: centerX,
          y: centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: milestone ? 1.4 + Math.random() * 0.4 : 0.7 + Math.random() * 0.3,
          initialLife: milestone ? 1.8 : 0.9,
          size: milestone ? Math.random() * 2.5 + 2 : Math.random() * 1.8 + 1,
          color,
          glow: milestone,
          gravity: milestone ? 0.25 : 0.4,
        });
      }
    },
    [prefersReducedMotion, skinConfig],
  );

  const updateParticles = useCallback((delta) => {
    if (!particlesRef.current.length) return;
    const dt = clamp(delta * 60, 0, 3);
    for (let i = particlesRef.current.length - 1; i >= 0; i -= 1) {
      const p = particlesRef.current[i];
      p.life -= delta;
      if (p.life <= 0) {
        particlesRef.current.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy = p.vy * 0.94 + p.gravity * dt * 0.6;
    }
  }, []);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => () => {
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const migrations = [
      {
        oldKey: 'snake_wrap',
        newKey: 'snake:wrap',
        setter: setWrap,
        validator: (v) => typeof v === 'boolean',
      },
      {
        oldKey: 'snake_skin',
        newKey: 'snake:skin',
        setter: setSkinId,
        validator: (v) =>
          typeof v === 'string' &&
          Object.prototype.hasOwnProperty.call(SKINS, v),
      },
      {
        oldKey: 'snake_colorblind_mode',
        newKey: 'snake:colorblind',
        setter: setColorblindMode,
        validator: (v) => typeof v === 'boolean',
      },
      {
        oldKey: 'snake_sound',
        newKey: 'snake:sound',
        setter: setSound,
        validator: (v) => typeof v === 'boolean',
      },
      {
        oldKey: 'snake_base_speed',
        newKey: 'snake:baseSpeed',
        setter: setBaseSpeed,
        validator: (v) => Number.isFinite(v) && v >= 50 && v <= 300,
      },
      {
        oldKey: 'snake_highscore',
        newKey: 'snake:highScore',
        setter: setHighScore,
        validator: (v) => typeof v === 'number',
      },
      {
        oldKey: 'snake_touch_controls',
        newKey: 'snake:touchControls',
        setter: setShowTouchControls,
        validator: (v) => typeof v === 'boolean',
      },
      {
        oldKey: 'snake_obstacles_enabled',
        newKey: 'snake:obstaclesEnabled',
        setter: setObstaclesEnabled,
        validator: (v) => typeof v === 'boolean',
      },
    ];
    migrations.forEach(({ oldKey, newKey, setter, validator }) => {
      try {
        const existing = window.localStorage.getItem(newKey);
        if (existing !== null) return;
        const legacy = window.localStorage.getItem(oldKey);
        if (legacy === null) return;
        const parsed = JSON.parse(legacy);
        if (validator && !validator(parsed)) return;
        window.localStorage.setItem(newKey, JSON.stringify(parsed));
        setter(parsed);
        window.localStorage.removeItem(oldKey);
      } catch {
        // ignore migration errors
      }
    });
  }, [
    setWrap,
    setSkinId,
    setColorblindMode,
    setSound,
    setBaseSpeed,
    setHighScore,
    setShowTouchControls,
    setObstaclesEnabled,
  ]);

  useEffect(() => {
    if (!prefersReducedMotion) return;
    particlesRef.current = [];
    setMilestoneFlash(false);
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
      milestoneTimeoutRef.current = null;
    }
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setReducedMotionPaused(true);
      if (runningRef.current) {
        runningRef.current = false;
        setRunning(false);
      }
      return;
    }
    if (reducedMotionPaused) {
      setReducedMotionPaused(false);
      if (!gameOver && !won && isFocused) {
        runningRef.current = true;
        setRunning(true);
      }
    }
  }, [prefersReducedMotion, reducedMotionPaused, gameOver, won, isFocused]);

  /**
   * Play a short tone if sound is enabled.
   * @param {number} freq frequency in Hz
   */
  const beep = useCallback(
    (freq) => {
      if (!sound) return;
      try {
        const ctx =
          audioCtx.current ||
          new (window.AudioContext || window.webkitAudioContext)();
        audioCtx.current = ctx;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          ctx.currentTime + 0.15,
        );
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } catch {
        // ignore audio errors
      }
    },
    [sound],
  );

  /** Render the current game state to the canvas. */
  const draw = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;

    ctx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    const [bgTop, bgMid, bgBottom] = skinConfig.background;
    const gradient = ctx.createLinearGradient(0, 0, 0, BOARD_SIZE);
    gradient.addColorStop(0, bgTop);
    gradient.addColorStop(0.5, bgMid);
    gradient.addColorStop(1, bgBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    // Subtle grid overlay for depth perception
    ctx.save();
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = skinConfig.gridAccent;
    ctx.beginPath();
    for (let i = 1; i < GRID_SIZE; i += 1) {
      const pos = i * CELL_SIZE + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, BOARD_SIZE);
      ctx.moveTo(0, pos);
      ctx.lineTo(BOARD_SIZE, pos);
    }
    ctx.stroke();
    ctx.restore();

    // Ghost path preview with adaptive color
    const ghost = [];
    let gx = snakeRef.current[0].x;
    let gy = snakeRef.current[0].y;
    let gdir = dirRef.current;
    const moves = moveQueueRef.current;
    for (let i = 0; i < 5; i += 1) {
      if (moves[i]) gdir = moves[i];
      gx += gdir.x;
      gy += gdir.y;
      if (wrap) {
        gx = (gx + GRID_SIZE) % GRID_SIZE;
        gy = (gy + GRID_SIZE) % GRID_SIZE;
      } else if (gx < 0 || gy < 0 || gx >= GRID_SIZE || gy >= GRID_SIZE) {
        break;
      }
      ghost.push({ x: gx, y: gy });
    }
    if (ghost.length) {
      ctx.fillStyle = colorblindMode
        ? 'rgba(125,211,252,0.35)'
        : 'rgba(74,222,128,0.35)';
      ghost.forEach((g, i) => {
        ctx.beginPath();
        ctx.arc((g.x + 0.5) * CELL_SIZE, (g.y + 0.5) * CELL_SIZE, 2.2 - i * 0.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Obstacles with beveled shading
    obstaclesRef.current.forEach((o) => {
      const x = o.x * CELL_SIZE;
      const y = o.y * CELL_SIZE;
      const obsGrad = ctx.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
      obsGrad.addColorStop(0, 'rgba(148,163,184,0.75)');
      obsGrad.addColorStop(1, 'rgba(71,85,105,0.95)');
      ctx.fillStyle = obsGrad;
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      ctx.strokeStyle = 'rgba(15,23,42,0.6)';
      ctx.strokeRect(x + 0.5, y + 0.5, CELL_SIZE - 1, CELL_SIZE - 1);
    });

    // Food with halo
    const food = foodRef.current;
    const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const fy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const foodGradient = ctx.createRadialGradient(
      fx,
      fy,
      CELL_SIZE * 0.2,
      fx,
      fy,
      CELL_SIZE * 0.8,
    );
    foodGradient.addColorStop(0, skinConfig.foodColor);
    foodGradient.addColorStop(0.45, hexToRgba(skinConfig.foodColor, 0.85));
    foodGradient.addColorStop(1, hexToRgba(skinConfig.foodColor, 0));
    ctx.fillStyle = foodGradient;
    ctx.fillRect(fx - CELL_SIZE, fy - CELL_SIZE, CELL_SIZE * 2, CELL_SIZE * 2);
    ctx.fillStyle = skinConfig.foodColor;
    ctx.beginPath();
    ctx.arc(fx, fy + 1, CELL_SIZE * 0.41, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.ellipse(fx + 2, fy - 5.6, 3.3, 1.6, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(fx - 2.5, fy - 1.4, 1.4, 0, Math.PI * 2);
    ctx.fill();
    if (colorblindMode) {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fx - CELL_SIZE * 0.2, fy);
      ctx.lineTo(fx + CELL_SIZE * 0.2, fy);
      ctx.moveTo(fx, fy - CELL_SIZE * 0.2);
      ctx.lineTo(fx, fy + CELL_SIZE * 0.2);
      ctx.stroke();
    }

    // Snake segments with dynamic shading
    const segments = snakeRef.current;
    segments.forEach((seg, index) => {
      const scale = seg.scale ?? 1;
      const size = CELL_SIZE * scale;
      const offset = (CELL_SIZE - size) / 2;
      const x = seg.x * CELL_SIZE + offset;
      const y = seg.y * CELL_SIZE + offset;
      const ratio = segments.length <= 1 ? 0 : index / (segments.length - 1 || 1);
      const fill = lerpColor(skinConfig.snakePalette.mid, skinConfig.snakePalette.tail, ratio);
      const highlight = lerpColor(skinConfig.snakePalette.head, skinConfig.snakePalette.mid, Math.sqrt(ratio));
      const bodyGradient = ctx.createLinearGradient(x, y, x + size, y + size);
      bodyGradient.addColorStop(0, highlight);
      bodyGradient.addColorStop(1, fill);
      ctx.fillStyle = bodyGradient;
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, size * (index === 0 ? 0.4 : 0.28));
      ctx.fill();
      ctx.strokeStyle = hexToRgba('#0f172a', 0.25);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      if (colorblindMode && index > 0) {
        ctx.strokeStyle = hexToRgba('#0f172a', 0.5);
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(x, y + size / 2);
        ctx.lineTo(x + size, y + size / 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (scale < 1) {
        seg.scale = prefersReducedMotion ? 1 : Math.min(1, scale + 0.1);
      }
    });

    // Dynamic lighting around the head
    const head = segments[0];
    if (head && !prefersReducedMotion) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cx = head.x * CELL_SIZE + CELL_SIZE / 2;
      const cy = head.y * CELL_SIZE + CELL_SIZE / 2;
      const glow = ctx.createRadialGradient(
        cx,
        cy,
        CELL_SIZE * 0.3,
        cx,
        cy,
        CELL_SIZE * 5,
      );
      glow.addColorStop(0, hexToRgba(skinConfig.snakePalette.head, 0.55));
      glow.addColorStop(0.4, hexToRgba(skinConfig.snakePalette.mid, 0.25));
      glow.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
      ctx.restore();
    }

    if (head) {
      const { x: dx, y: dy } = dirRef.current;
      for (const side of [-1, 1]) {
        const x = (head.x + 0.5) * CELL_SIZE + dx * 2.5 - dy * side * 3.5;
        const y = (head.y + 0.5) * CELL_SIZE + dy * 2.5 + dx * side * 3.5;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Particles overlay
    if (particlesRef.current.length) {
      ctx.save();
      particlesRef.current.forEach((p) => {
        const lifeRatio = clamp(p.life / p.initialLife, 0, 1);
        const alpha = clamp(lifeRatio + 0.1, 0, 1);
        if (p.glow) {
          const glowParticle = ctx.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            p.size * 4,
          );
          glowParticle.addColorStop(0, hexToRgba(p.color, alpha));
          glowParticle.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = glowParticle;
          ctx.globalAlpha = 0.6 * alpha;
          ctx.fillRect(p.x - p.size * 4, p.y - p.size * 4, p.size * 8, p.size * 8);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = hexToRgba(p.color, clamp(alpha + 0.2, 0, 1));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
  }, [wrap, colorblindMode, skinConfig, prefersReducedMotion]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    ctxRef.current = ctx;
    draw();
    // The resize hook resets the bitmap even while the clock is stopped.
    if (!ctx || typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(draw);
    observer.observe(canvasRef.current, { attributeFilter: ['width', 'height'] });
    return () => observer.disconnect();
  }, [draw, canvasRef]);

  /** Advance the game state by one step. */
  const finalizeRun = useCallback(
    ({ collisionType = null } = {}) => {
      setLastCollision(collisionType);
      const { x, y } = snakeRef.current[0];
      const ending = { x, y, score: scoreRef.current, steps: stepCountRef.current };
      if (playingRef.current) {
        const expected = expectedEndRef.current;
        if (expected) {
          const matches = Object.keys(ending).every((key) => ending[key] === expected[key]);
          setReplayResult(`${matches ? 'Replay verified' : 'Replay differs'} · score ${ending.score} · cell ${x + 1}, ${y + 1}`);
        }
        return;
      }
      if (!(inputLogRef.current.length || stepCountRef.current > 0)) return;
      const name = `replay-${Date.now()}`;
      saveReplay(name, {
        seed: seedRef.current,
        ending,
        settings: {
          openBoard: true,
          wrap,
          obstaclesEnabled,
          obstaclePack,
          baseSpeed,
          skinId,
        },
        inputs: inputLogRef.current,
      });
      setLastReplayName(name);
      setSelectedReplay(name);
    },
    [
      saveReplay,
      wrap,
      obstaclesEnabled,
      obstaclePack,
      baseSpeed,
      skinId,
      setLastReplayName,
    ],
  );

  const advanceGame = useCallback(() => {
    if (playingRef.current && replayModeRef.current === 'frames') {
      const frames = legacyPlaybackRef.current;
      const idx = legacyPlaybackIndexRef.current;
      if (!frames || idx >= frames.length) {
        playingRef.current = false;
        runningRef.current = false;
        setRunning(false);
        return;
      }
      const frame = frames[idx];
      legacyPlaybackIndexRef.current += 1;
      snakeRef.current = frame.snake.map((s) => ({ ...s }));
      foodRef.current = { ...frame.food };
      obstaclesRef.current = frame.obstacles.map((o) => ({ ...o }));
      const frameScore = frame.score ?? 0;
      scoreRef.current = frameScore;
      setScore(frameScore);
      return;
    }
    if (playingRef.current) {
      const inputs = replayInputsRef.current;
      while (
        replayIndexRef.current < inputs.length &&
        inputs[replayIndexRef.current].stepIndex === stepCountRef.current
      ) {
        moveQueueRef.current.push(inputs[replayIndexRef.current].dir);
        replayIndexRef.current += 1;
      }
    }

    if (moveQueueRef.current.length) {
      const next = moveQueueRef.current.shift();
      if (
        next &&
        (dirRef.current.x + next.x !== 0 || dirRef.current.y + next.y !== 0)
      ) {
        dirRef.current = next;
      }
    }

    const consumedFood = { ...foodRef.current };
    const result = stepSnake(
      {
        snake: snakeRef.current.map((seg) => ({ x: seg.x, y: seg.y })),
        food: { ...foodRef.current },
        obstacles: obstaclesRef.current.map((o) => ({ x: o.x, y: o.y })),
      },
      dirRef.current,
      { wrap, gridSize: GRID_SIZE, random: randomRef.current },
    );

    if (result.collision !== 'none') {
      finalizeRun({ collisionType: result.collision });
      haptics.danger();
      setGameOver(true);
      setWon(false);
      runningRef.current = false;
      setRunning(false);
      playingRef.current = false;
      beep(120);
      return;
    }
    const nextSnake = result.state.snake.map((seg) => ({ ...seg, scale: 1 }));
    if (result.grew && !prefersReducedMotion && nextSnake.length) {
      nextSnake[0].scale = 0.74;
    }
    snakeRef.current = nextSnake;
    foodRef.current = { ...result.state.food };
    obstaclesRef.current = result.state.obstacles.map((o) => ({ ...o }));

    if (result.grew) {
      const nextScore = scoreRef.current + 1;
      scoreRef.current = nextScore;
      setScore(nextScore);
      haptics.score();
      beep(440);
      setSpeed((s) => Math.max(50, s * 0.95));
      spawnParticles(consumedFood);
      if (nextScore > 0 && nextScore % 5 === 0) {
        triggerMilestoneFlash();
        if (nextSnake.length) {
          spawnParticles(nextSnake[0], { milestone: true });
        }
      }
    }

    stepCountRef.current += 1;

    if (result.won) {
      finalizeRun();
      playingRef.current = false;
      setWon(true);
      setGameOver(false);
      runningRef.current = false;
      setRunning(false);
      beep(620);
    }
  }, [
    wrap,
    beep,
    haptics,
    prefersReducedMotion,
    setRunning,
    setSpeed,
    spawnParticles,
    triggerMilestoneFlash,
    finalizeRun,
  ]);

  const tick = useCallback(
    (delta) => {
      if (!prefersReducedMotion) {
        updateParticles(delta);
      }
      accumulatorRef.current += delta * 1000;
      if (accumulatorRef.current < speedRef.current) {
        draw();
        return;
      }
      while (accumulatorRef.current >= speedRef.current) {
        accumulatorRef.current -= speedRef.current;
        advanceGame();
        if (!runningRef.current) break;
      }
      draw();
    },
    [advanceGame, draw, updateParticles, prefersReducedMotion],
  );

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    if (!isFocused && running) {
      focusPausedRef.current = true;
      runningRef.current = false;
      setRunning(false);
      return;
    }
    if (
      isFocused &&
      focusPausedRef.current &&
      !gameOver &&
      !won &&
      !reducedMotionPaused
    ) {
      focusPausedRef.current = false;
      runningRef.current = true;
      setRunning(true);
    }
  }, [isFocused, running, gameOver, won, reducedMotionPaused]);

  useGameLoop(tick, running && !waiting);

  const enqueueDirection = useCallback(
    ({ x, y }) => {
      if (!runningRef.current || playingRef.current || gameOver || won) return;
      const queue = moveQueueRef.current;
      const curr = queue.length ? queue[queue.length - 1] : dirRef.current;
      if (curr.x + x === 0 && curr.y + y === 0) return;
      if (waiting) setWaiting(false);
      if (curr.x === x && curr.y === y) return;
      if (queue.length >= MAX_QUEUE) return;
      queue.push({ x, y });
      inputLogRef.current.push({
        stepIndex: stepCountRef.current,
        dir: { x, y },
      });
    },
    [gameOver, waiting, won],
  );

  useGameControls(enqueueDirection, 'snake', {
    enabled: running,
    preventDefault: true,
    isFocused,
    targetRef: canvasRef,
  });

  useEffect(() => {
    if ((gameOver || won) && score > highScore) {
      setHighScore(score);
    }
  }, [gameOver, won, score, highScore, setHighScore]);

  useEffect(() => {
    if (gameOver) haptics.gameOver();
  }, [gameOver, haptics]);

  /** Reset the game to its initial state. */
  const reset = useCallback((nextObstacles) => {
    const nextSeed = makeSeed();
    seedRef.current = nextSeed;
    const base = buildInitialState(nextSeed, {
      openBoard: true,
      obstaclesEnabled: typeof nextObstacles === 'boolean' ? nextObstacles : obstaclesEnabled,
    });
    expectedEndRef.current = null;
    setReplayResult('');
    setWaiting(true);
    snakeRef.current = base.snake.map((seg) => ({ ...seg, scale: 1 }));
    foodRef.current = { ...base.food };
    obstaclesRef.current = base.obstacles.map((o) => ({ ...o }));
    dirRef.current = { x: 1, y: 0 };
    moveQueueRef.current = [];
    playingRef.current = false;
    replayModeRef.current = 'inputs';
    legacyPlaybackRef.current = [];
    legacyPlaybackIndexRef.current = 0;
    replayInputsRef.current = [];
    replayIndexRef.current = 0;
    inputLogRef.current = [];
    stepCountRef.current = 0;
    accumulatorRef.current = 0;
    const shouldRun = !prefersReducedMotion && isFocused;
    runningRef.current = shouldRun;
    setScore(0);
    scoreRef.current = 0;
    setGameOver(false);
    setWon(false);
    setLastCollision(null);
    setRunning(shouldRun);
    setSpeed(baseSpeed);
    speedRef.current = baseSpeed;
    particlesRef.current = [];
    setMilestoneFlash(false);
    setReducedMotionPaused(prefersReducedMotion);
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
      milestoneTimeoutRef.current = null;
    }
    draw();
  }, [baseSpeed, buildInitialState, draw, isFocused, makeSeed, obstaclesEnabled, prefersReducedMotion]);

  const startReplay = useCallback(
    (name) => {
      const data = loadReplay(name);
      if (!data) return;
      expectedEndRef.current = data.ending;
      setReplayResult('');
      const hasLegacyFrames = Array.isArray(data.frames) && data.frames.length > 0;
      replayModeRef.current = hasLegacyFrames ? 'frames' : 'inputs';
      legacyPlaybackRef.current = hasLegacyFrames ? data.frames : [];
      legacyPlaybackIndexRef.current = 0;
      replayInputsRef.current = data.inputs || [];
      replayIndexRef.current = 0;
      stepCountRef.current = 0;
      inputLogRef.current = [];
      playingRef.current = true;
      setWaiting(false);
      const settings = data.settings || {};
      if (settings.wrap !== undefined) setWrap(settings.wrap);
      if (settings.obstaclesEnabled !== undefined) {
        setObstaclesEnabled(settings.obstaclesEnabled);
      }
      if (Number.isFinite(settings.baseSpeed) && settings.baseSpeed >= 50 && settings.baseSpeed <= 300) {
        setBaseSpeed(settings.baseSpeed);
        setSpeed(settings.baseSpeed);
        speedRef.current = settings.baseSpeed;
      } else {
        setSpeed(baseSpeed);
        speedRef.current = baseSpeed;
      }
      if (settings.skinId !== undefined) setSkinId(settings.skinId);
      const replaySeed = data.seed || makeSeed();
      seedRef.current = replaySeed;
      const base = buildInitialState(replaySeed, settings);
      snakeRef.current = base.snake.map((seg) => ({ ...seg, scale: 1 }));
      obstaclesRef.current = base.obstacles.map((o) => ({ ...o }));
      foodRef.current = { ...base.food };
      dirRef.current = { x: 1, y: 0 };
      moveQueueRef.current = [];
      accumulatorRef.current = 0;
      const shouldRun = !prefersReducedMotion && isFocused;
      setReducedMotionPaused(prefersReducedMotion);
      setRunning(shouldRun);
      runningRef.current = shouldRun;
      setGameOver(false);
      setWon(false);
      setLastCollision(null);
      if (hasLegacyFrames) {
        const first = data.frames[0];
        snakeRef.current = first.snake.map((s) => ({ ...s }));
        obstaclesRef.current = first.obstacles.map((o) => ({ ...o }));
        foodRef.current = { ...first.food };
        const frameScore = first.score ?? 0;
        scoreRef.current = frameScore;
        setScore(frameScore);
      } else {
        scoreRef.current = 0;
        setScore(0);
      }
    },
    [
      baseSpeed,
      buildInitialState,
      isFocused,
      loadReplay,
      makeSeed,
      prefersReducedMotion,
      setBaseSpeed,
      setObstaclesEnabled,
      setSkinId,
      setSpeed,
      setWrap,
    ],
  );

  const handlePauseChange = useCallback(
    (paused) => {
      if (paused) {
        runningRef.current = false;
        setRunning(false);
        return;
      }
      if (reducedMotionPaused) {
        return;
      }
      if (playingRef.current || (!gameOver && !won)) {
        runningRef.current = true;
        setRunning(true);
      }
    },
    [gameOver, won, reducedMotionPaused],
  );

  const handleBaseSpeedChange = useCallback(
    (event) => {
      const value = Number(event.target.value);
      setBaseSpeed(value);
      setSpeed(value);
    },
    [setBaseSpeed, setSpeed],
  );

  const resetHighScore = useCallback(() => setHighScore(0), [setHighScore]);

  const replayOptions = listReplays();
  const settingsPanel = (
    <div className="space-y-3 text-sm text-slate-100">
      <div className="space-y-2">
        <label className="flex items-center justify-between gap-2">
          <span>Wrap</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={wrap}
            aria-label="Wrap"
            onChange={(e) => setWrap(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Obstacles</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={obstaclesEnabled}
            aria-label="Obstacles"
            onChange={(e) => {
              setObstaclesEnabled(e.target.checked);
              reset(e.target.checked);
            }}
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Sound</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={sound}
            aria-label="Sound"
            onChange={(e) => setSound(e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Haptics</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={haptics.enabled}
            aria-label="Haptics"
            onChange={haptics.toggle}
          />
        </label>
      </div>
      <div className="space-y-2">
        <label htmlFor="snake-skin" className="flex items-center justify-between gap-2">
          <span>Skin</span>
          <select
            id="snake-skin"
            className="bg-gray-800/80 rounded px-2 py-1 focus:outline-none focus:ring"
            value={skinId}
            onChange={(e) => setSkinId(e.target.value)}
          >
            {Object.entries(SKINS).map(([key, skin]) => (
              <option key={key} value={key}>
                {skin.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Colorblind assist</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={colorblindMode}
            aria-label="Colorblind assist"
            onChange={(e) => setColorblindMode(e.target.checked)}
          />
        </label>
      </div>
      <div className="space-y-2">
        <label htmlFor="snake-speed" className="flex flex-col gap-2">
          <span className="flex items-center justify-between">
            <span>Base speed</span>
            <span className="text-xs text-slate-400">{baseSpeed}ms</span>
          </span>
          <input
            id="snake-speed"
            type="range"
            min="50"
            max="300"
            step="10"
            value={baseSpeed}
            onChange={handleBaseSpeedChange}
            aria-label="Base speed"
            className="accent-emerald-400"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Touch D-pad</span>
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={showTouchControls}
            aria-label="Touch D-pad"
            onChange={(e) => setShowTouchControls(e.target.checked)}
          />
        </label>
      </div>
      <div className="space-y-2">
        <label htmlFor="snake-replay" className="flex items-center justify-between gap-2">
          <span>Replay</span>
          <select
            id="snake-replay"
            className="bg-gray-800/80 rounded px-2 py-1 focus:outline-none focus:ring"
            value={selectedReplay}
            onChange={(e) => setSelectedReplay(e.target.value)}
          >
            <option value="">Select</option>
            {replayOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 px-3 py-1 bg-gray-700/80 rounded shadow-sm transition hover:bg-gray-600 focus:outline-none focus:ring disabled:opacity-50"
            onClick={() => startReplay(selectedReplay)}
            disabled={!selectedReplay}
          >
            Play
          </button>
          <button
            type="button"
            className="flex-1 px-3 py-1 bg-gray-700/80 rounded shadow-sm transition hover:bg-gray-600 focus:outline-none focus:ring disabled:opacity-50"
            onClick={() => {
              removeReplay(selectedReplay);
              setSelectedReplay('');
            }}
            disabled={!selectedReplay}
          >
            Delete
          </button>
        </div>
      </div>
      <button
        type="button"
        className="w-full px-3 py-1 bg-gray-700/80 rounded shadow-sm transition hover:bg-gray-600 focus:outline-none focus:ring"
        onClick={resetHighScore}
      >
        Reset high score
      </button>
    </div>
  );

  return (
    <GameLayout
      gameId="snake"
      score={score}
      highScore={highScore}
      onPauseChange={handlePauseChange}
      onRestart={reset}
      pauseHotkeys={[' ', 'space', 'spacebar']}
      restartHotkeys={['r']}
      settingsPanel={settingsPanel}
      isFocused={isFocused}
    >
      <div className={`${arcadeCss.surface} flex h-full min-h-0 w-full flex-col items-center bg-ub-cool-grey px-3 pb-2 text-white select-none`}>
        <p id="snake-instructions" className="sr-only">
          Use arrow keys or swipe to move. Press Space to pause and R to restart.
        </p>
        <div className={`${arcadeCss.snakeField} relative flex w-full min-h-48 flex-1 items-center justify-center`}>
          <canvas
            ref={canvasRef}
            className="touch-none bg-gray-900/80 border border-gray-700/70 shadow-xl w-full h-full rounded"
            tabIndex={0}
            aria-label="Snake game board"
            aria-describedby="snake-instructions"
          />
          {waiting && running && !reducedMotionPaused && (
            <button
              type="button"
              className={`${arcadeCss.snakeStart} absolute bottom-[12%] rounded-full border border-emerald-300/40 bg-slate-950/95 px-4 py-2 text-sm font-medium text-emerald-200 shadow-lg hover:bg-slate-800 focus-visible:ring`}
              onClick={() => enqueueDirection({ x: 1, y: 0 })}
            >
              {isTouch ? 'Tap or swipe to start' : 'Play • ↑ ↓ → to start'}
            </button>
          )}
          {reducedMotionPaused && !gameOver && !won && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-auto bg-black/75 px-4 text-center"
              role="status"
              aria-live="polite"
            >
              <div className="text-lg font-semibold text-slate-100">
                Reduced motion is enabled. Press Resume to play.
              </div>
              <button
                type="button"
                className="px-4 py-1.5 bg-emerald-500/90 text-slate-900 font-semibold rounded shadow-sm transition hover:bg-emerald-400 focus:outline-none focus:ring"
                onClick={() => {
                  setReducedMotionPaused(false);
                  if (!gameOver && !won && isFocused) {
                    runningRef.current = true;
                    setRunning(true);
                  }
                }}
              >
                Resume
              </button>
            </div>
          )}
          {gameOver && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-auto bg-black/75 px-4 text-center"
              role="status"
              aria-live="polite"
            >
              <div className="text-2xl font-semibold text-rose-200">
                Game Over
              </div>
              <div className="text-sm text-slate-200">
                {collisionMessage}
                {replayResult && <p>{replayResult}</p>}
              </div>
              <div className="text-xs text-slate-300">
                Press R or Restart to try again.
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="px-3 py-1 bg-rose-500/90 text-slate-950 font-semibold rounded shadow-sm transition hover:bg-rose-400 focus:outline-none focus:ring"
                  onClick={reset}
                >
                  Restart
                </button>
                <button
                  type="button"
                  className="px-3 py-1 bg-gray-700/90 text-slate-100 font-semibold rounded shadow-sm transition hover:bg-gray-600 focus:outline-none focus:ring disabled:opacity-50"
                  onClick={() => startReplay(lastReplayName)}
                  disabled={!lastReplayName}
                >
                  Watch replay
                </button>
              </div>
            </div>
          )}
          {won && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-auto bg-black/75 px-4 text-center"
              role="status"
              aria-live="polite"
            >
              <div className="text-2xl font-semibold text-emerald-200">
                You win!
                {replayResult && <p>{replayResult}</p>}
              </div>
              <div className="text-sm text-slate-200">
                Press R or Restart to play again.
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="px-3 py-1 bg-emerald-500/90 text-slate-950 font-semibold rounded shadow-sm transition hover:bg-emerald-400 focus:outline-none focus:ring"
                  onClick={reset}
                >
                  Restart
                </button>
                <button
                  type="button"
                  className="px-3 py-1 bg-gray-700/90 text-slate-100 font-semibold rounded shadow-sm transition hover:bg-gray-600 focus:outline-none focus:ring disabled:opacity-50"
                  onClick={() => startReplay(lastReplayName)}
                  disabled={!lastReplayName}
                >
                  Watch replay
                </button>
              </div>
            </div>
          )}
          {milestoneFlash && (
            <div
              className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500/80 px-4 py-1 text-sm font-semibold text-slate-900 shadow-lg backdrop-blur"
              role="status"
              aria-live="polite"
            >
              Milestone {score}!
            </div>
          )}
        </div>
        {showTouchControls && (
          <div className={`${arcadeCss.sidePad} mt-4 grid grid-cols-3 gap-2 text-lg`}>
            <div />
            <button
              type="button"
              onPointerDown={() => enqueueDirection({ x: 0, y: -1 })}
              className="h-12 w-12 rounded bg-gray-800/80 shadow-sm transition hover:bg-gray-700 focus:outline-none focus:ring"
              aria-label="Move up"
            >
              ↑
            </button>
            <div />
            <button
              type="button"
              onPointerDown={() => enqueueDirection({ x: -1, y: 0 })}
              className="h-12 w-12 rounded bg-gray-800/80 shadow-sm transition hover:bg-gray-700 focus:outline-none focus:ring"
              aria-label="Move left"
            >
              ←
            </button>
            <button
              type="button"
              onPointerDown={() => enqueueDirection({ x: 0, y: 1 })}
              className="h-12 w-12 rounded bg-gray-800/80 shadow-sm transition hover:bg-gray-700 focus:outline-none focus:ring"
              aria-label="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              onPointerDown={() => enqueueDirection({ x: 1, y: 0 })}
              className="h-12 w-12 rounded bg-gray-800/80 shadow-sm transition hover:bg-gray-700 focus:outline-none focus:ring"
              aria-label="Move right"
            >
              →
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
};

export default Snake;
