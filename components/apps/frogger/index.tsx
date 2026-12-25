import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { logEvent } from '../../../utils/analytics';
import { vibrate } from '../Games/common/haptics';
import {
  generateLaneConfig,
  SKINS,
  SKIN_GROUPS,
  getRandomSkin,
} from '../../../apps/games/frogger/config';
import type { SkinGroup, SkinName } from '../../../apps/games/frogger/config';
import { getLevelConfig } from '../../../apps/games/frogger/levels';
import styles from './crossing.module.css';
import GameLayout from '../GameLayout';
import { GAME_INSTRUCTIONS } from '../HelpOverlay';
import useInputMapping from '../Games/common/input-remap/useInputMapping';
import useCanvasResize from '../../../hooks/useCanvasResize';
import usePersistentState from '../../../hooks/usePersistentState';
import usePrefersReducedMotion from '../../../hooks/usePrefersReducedMotion';
import {
  clampDelta,
  handlePads,
  populateLane,
  initLane,
  updateCars,
  updateLogs,
} from './engine';
import { renderFroggerFrame } from './render';
import { consumeGameKey, shouldHandleGameKey } from '../../../utils/gameInput';
import {
  CELL_SIZE,
  FROG_HOP_DURATION,
  GRID_HEIGHT,
  GRID_WIDTH,
  PAD_POSITIONS,
  RIPPLE_DURATION,
} from './types';
import type {
  Difficulty,
  FrogPosition,
  FroggerAnimationState,
  FroggerSplash,
  LaneState,
} from './types';

const TIME_PER_DIFF: Record<Difficulty, number> = {
  easy: 72,
  normal: 60,
  hard: 50,
};
const MIN_LEVEL_TIME = 25;
const DEFAULT_COLOR_MODE = 'vibrant';
const DIFFICULTY_MULTIPLIERS: Record<Difficulty, number> = {
  easy: 0.8,
  normal: 1,
  hard: 1.2,
};

const initialFrog: FrogPosition = { x: Math.floor(GRID_WIDTH / 2), y: GRID_HEIGHT - 1 };

const getLevelTime = (diff: Difficulty, lvl: number) =>
  Math.max(MIN_LEVEL_TIME, TIME_PER_DIFF[diff] - (lvl - 1) * 2);

const buildLaneState = (level: number, diff: Difficulty) => {
  const mult = DIFFICULTY_MULTIPLIERS[diff];
  const base = getLevelConfig(level);
  const lanes = generateLaneConfig(level, mult, base);
  return {
    cars: lanes.cars.map((lane, index) => populateLane(initLane(lane, index + 1), false)),
    logs: lanes.logs.map((lane, index) => populateLane(initLane(lane, index + 101), true)),
  };
};

interface FroggerProps {
  windowMeta?: {
    isFocused?: boolean;
  };
}

const isDifficulty = (value: unknown): value is Difficulty =>
  value === 'easy' || value === 'normal' || value === 'hard';

const isSkinGroup = (value: unknown): value is SkinGroup =>
  value === 'vibrant' || value === 'accessible';

const isSkinName = (value: unknown): value is SkinName =>
  typeof value === 'string' && value in SKINS;

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

const isVolume = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

const isNonNegativeNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const Frogger = ({ windowMeta }: FroggerProps = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const hasMoved = useRef(false);
  const frogSprite = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const sprite = new Image();
    sprite.src = '/games/sprites/frog-0.webp';
    frogSprite.current = sprite;
    return () => { frogSprite.current = null; };
  }, []);

  const initialTime = getLevelTime('normal', 1);
  const initialLanes = useMemo(() => buildLaneState(1, 'normal'), []);
  const [bindings] = useInputMapping('frogger', GAME_INSTRUCTIONS.frogger.actions);
  const mapping = bindings as Record<string, string>;
  const canvasRef = useCanvasResize(
    GRID_WIDTH * CELL_SIZE,
    GRID_HEIGHT * CELL_SIZE,
  );
  const furthestRow = useRef(initialFrog.y);

  const frogRef = useRef<FrogPosition>({ ...initialFrog });
  const carsRef = useRef<LaneState[]>(initialLanes.cars);
  const logsRef = useRef<LaneState[]>(initialLanes.logs);
  const padsRef = useRef<boolean[]>(PAD_POSITIONS.map(() => false));
  const [pads, setPads] = useState<boolean[]>(PAD_POSITIONS.map(() => false));
  const [status, setStatus] = useState('');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [difficulty, setDifficulty] = usePersistentState<Difficulty>(
    'frogger:difficulty',
    'normal',
    isDifficulty,
  );
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  const [soundEnabled, setSoundEnabled] = usePersistentState<boolean>(
    'frogger:sound',
    true,
    isBoolean,
  );
  const [soundVolume, setSoundVolume] = usePersistentState<number>(
    'frogger:soundVolume',
    0.6,
    isVolume,
  );
  const soundRef = useRef(soundEnabled);
  const volumeRef = useRef(soundVolume);
  const [highScore, setHighScore] = usePersistentState<number>(
    'frogger:highScore',
    0,
    isNonNegativeNumber,
  );
  const prefersReducedMotion = usePrefersReducedMotion();
  const reduceMotionRef = useRef(prefersReducedMotion);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const nextLife = useRef(500);
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rippleRef = useRef(0);
  const splashesRef = useRef<FroggerSplash[]>([]);
  const [slowTime, setSlowTime] = usePersistentState<boolean>(
    'frogger:slowTime',
    false,
    isBoolean,
  );
  const slowTimeRef = useRef(slowTime);
  const [colorMode, setColorMode] = usePersistentState<SkinGroup>(
    'frogger:colorMode',
    DEFAULT_COLOR_MODE as SkinGroup,
    isSkinGroup,
  );
  const [skin, setSkin] = usePersistentState<SkinName>(
    'frogger:skin',
    'spring',
    isSkinName,
  );
  const [showHitboxes, setShowHitboxes] = usePersistentState<boolean>(
    'frogger:hitboxes',
    false,
    isBoolean,
  );
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [goals, setGoals] = useState(0);
  const deathStreakRef = useRef(0);
  const safeFlashRef = useRef(0);
  const livesRef = useRef(lives);
  const levelRef = useRef(level);
  const statusRef = useRef(status);
  const hitFlashRef = useRef(0);
  const pendingDeathRef = useRef<FrogPosition | null>(null);
  const gradientCacheRef = useRef<Record<string, CanvasGradient>>({});
  const frogAnimationRef = useRef<FroggerAnimationState>({
    start: { ...initialFrog },
    end: { ...initialFrog },
    progress: 1,
  });
  const lightingRef = useRef(0);
  const timeRef = useRef(initialTime);
  const lastTimerBroadcastRef = useRef(initialTime);

  useEffect(() => {
    padsRef.current = pads;
    setGoals(pads.filter(Boolean).length);
  }, [pads]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    volumeRef.current = soundVolume;
  }, [soundVolume]);
  useEffect(() => {
    reduceMotionRef.current = prefersReducedMotion;
  }, [prefersReducedMotion]);
  useEffect(() => {
    slowTimeRef.current = slowTime;
  }, [slowTime]);
  useEffect(() => {
    livesRef.current = lives;
  }, [lives]);
  useEffect(() => {
    levelRef.current = level;
  }, [level]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    lastTimerBroadcastRef.current = timeLeft;
  }, [timeLeft]);
  useEffect(() => {
    gradientCacheRef.current = {};
  }, [skin]);
  useEffect(() => {
    const available = SKIN_GROUPS[colorMode];
    if (available && !available.includes(skin)) {
      setSkin(available[0]);
    }
  }, [colorMode, skin, setSkin]);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('frogger-highscore') || 0);
      if (Number.isFinite(saved) && saved > highScore) {
        setHighScore(saved);
      }
      if (saved > 0) {
        localStorage.removeItem('frogger-highscore');
      }
    } catch {
      /* ignore */
    }
  }, [highScore, setHighScore]);
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
    }
  }, [score, highScore, setHighScore]);

  const playTone = useCallback((freq: number, duration = 0.1) => {
    if (!soundRef.current) return;
    if (!audioCtxRef.current) {
      const AudioConstructor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioConstructor) return;
      try {
        audioCtxRef.current = new AudioConstructor();
      } catch {
        return;
      }
    }
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12 * volumeRef.current, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }, []);

  const syncTimer = useCallback((diff: Difficulty, lvl: number) => {
    const nextTime = getLevelTime(diff, lvl);
    timeRef.current = nextTime;
    lastTimerBroadcastRef.current = nextTime;
    setTimeLeft(nextTime);
  }, []);

  const alignFrogToStart = useCallback(() => {
    furthestRow.current = initialFrog.y;
    frogRef.current = { ...initialFrog };
    frogAnimationRef.current = {
      start: { ...initialFrog },
      end: { ...initialFrog },
      progress: 1,
    };
  }, []);

  const moveFrog = useCallback(
    (dx: number, dy: number) => {
      if (pausedRef.current || pendingDeathRef.current || !livesRef.current || !isFocused) return;
      const prev = frogRef.current;
      const y = prev.y + dy;
      const x = y === 1 || y === 2 ? prev.x + dx : Math.round(prev.x + dx);
      if (x < 0 || x >= GRID_WIDTH || y < 0 || y >= GRID_HEIGHT) return;
      hasMoved.current = true;
      const next = { x, y };
      frogRef.current = next;
      if (!reduceMotionRef.current) {
        frogAnimationRef.current = {
          start: { ...prev },
          end: next,
          progress: 0,
        };
      } else {
        frogAnimationRef.current = {
          start: next,
          end: next,
          progress: 1,
        };
      }
      vibrate(50);
      if (y < furthestRow.current) {
        furthestRow.current = y;
        setScore((s) => s + 10);
      }
      playTone(440, 0.05);
    },
    [isFocused, playTone],
  );

  const startHold = useCallback(
    (dx: number, dy: number) => {
      if (holdRef.current !== null) clearInterval(holdRef.current);
      moveFrog(dx, dy);
      holdRef.current = setInterval(() => moveFrog(dx, dy), 220);
    },
    [moveFrog],
  );

  const endHold = useCallback(() => {
    if (holdRef.current) {
      clearInterval(holdRef.current);
      holdRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (paused || !isFocused || !lives) endHold();
    return endHold;
  }, [paused, isFocused, lives, endHold]);

  useEffect(() => () => {
    const ctx = audioCtxRef.current;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
    audioCtxRef.current = null;
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (!shouldHandleGameKey(e, { isFocused })) return;
      if (paused || !lives) return;
      const key = e.key.toLowerCase();
      const action = Object.keys(mapping).find((name) => mapping[name].toLowerCase() === key)
        ?? ({ a: 'left', d: 'right', w: 'up', s: 'down' } as Record<string, string>)[key];
      const moves: Record<string, [number, number]> = {
        left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1],
      };
      if (action && moves[action]) {
        consumeGameKey(e);
        moveFrog(...moves[action]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFocused, lives, mapping, moveFrog, paused]);

  useEffect(() => {
    const container = canvasRef.current;
    let startX = 0;
    let startY = 0;
    const handleStart = (e: TouchEvent) => {
      if (!isFocused) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };
    const handleEnd = (e: TouchEvent) => {
      if (!isFocused) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 30) moveFrog(1, 0);
        else if (dx < -30) moveFrog(-1, 0);
      } else {
        if (dy > 30) moveFrog(0, 1);
        else if (dy < -30) moveFrog(0, -1);
      }
    };
    container?.addEventListener('touchstart', handleStart);
    container?.addEventListener('touchend', handleEnd);
    return () => {
      container?.removeEventListener('touchstart', handleStart);
      container?.removeEventListener('touchend', handleEnd);
    };
  }, [canvasRef, isFocused, moveFrog]);

  useEffect(() => {
    logEvent({ category: 'Frogger', action: 'level_start', value: 1 });
  }, []);

  const reset = useCallback(
    (full = false, diff: Difficulty = difficulty, lvl: number = level) => {
      endHold();
      alignFrogToStart();
      hasMoved.current = false;
      hitFlashRef.current = 0;
      pendingDeathRef.current = null;
      const targetLevel = full ? 1 : lvl;
      const lanes = buildLaneState(targetLevel, diff);
      carsRef.current = lanes.cars;
      logsRef.current = lanes.logs;
      setStatus('');
      syncTimer(diff, targetLevel);
      if (full) {
        setScore(0);
        livesRef.current = 3;
        setLives(3);
        setPads(PAD_POSITIONS.map(() => false));
        setLevel(1);
        setGoals(0);
        nextLife.current = 500;
        deathStreakRef.current = 0;
        logEvent({
          category: 'Frogger',
          action: 'level_start',
          value: 1,
        });
      }
    },
    [alignFrogToStart, difficulty, endHold, level, syncTimer],
  );

  // Persisted difficulty arrives after the initial render. Apply it to
  // both the lane velocities and the countdown before the first move.
  const appliedDifficulty = useRef<Difficulty>('normal');
  useEffect(() => {
    if (appliedDifficulty.current === difficulty) return;
    appliedDifficulty.current = difficulty;
    reset(true, difficulty);
  }, [difficulty, reset]);

  const loseLife = useCallback(
    (pos?: FrogPosition | null) => {
      if (pos && pos.y <= 2) {
        splashesRef.current.push({
          x: (Math.floor(pos.x) + 0.5) * CELL_SIZE,
          y: (pos.y + 0.5) * CELL_SIZE,
          t: 0,
        });
      }
      deathStreakRef.current += 1;
      if (deathStreakRef.current >= 2) safeFlashRef.current = 2;
      logEvent({ category: 'Frogger', action: 'death', value: levelRef.current });
      playTone(220, 0.2);
      endHold();
      livesRef.current = Math.max(0, livesRef.current - 1);
      setLives(livesRef.current);
      if (!livesRef.current) {
        statusRef.current = 'Game Over';
        setStatus('Game Over. Press Restart to play again.');
      } else {
        reset();
      }
    },
    [endHold, playTone, reset],
  );

  useEffect(() => {
    if (paused || !lives || !isFocused) return;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let last = performance.now();
    let raf = 0;
    const loop = (time: number) => {
      const rawDt = (time - last) / 1000;
      last = time;
      const isPaused = pausedRef.current;
      const dtSim = isPaused
        ? 0
        : clampDelta(rawDt, 0.25) * (slowTimeRef.current ? 0.7 : 1);
      const rippleSpeed = reduceMotionRef.current ? 1.6 : 4;
      rippleRef.current += dtSim * rippleSpeed;
      lightingRef.current = (lightingRef.current + dtSim * 0.6) % (Math.PI * 2);
      if (frogAnimationRef.current.progress < 1) {
        const hopDuration = reduceMotionRef.current
          ? FROG_HOP_DURATION * 0.6
          : FROG_HOP_DURATION;
        frogAnimationRef.current.progress = Math.min(
          1,
          frogAnimationRef.current.progress + dtSim / hopDuration,
        );
      }
      if (!isPaused && hasMoved.current) {
        const nextTime = Math.max(0, timeRef.current - dtSim);
        if (nextTime !== timeRef.current) {
          timeRef.current = nextTime;
          if (Math.ceil(nextTime) !== Math.ceil(lastTimerBroadcastRef.current)) {
            lastTimerBroadcastRef.current = nextTime;
            setTimeLeft(nextTime);
          }
        }
        if (nextTime <= 0 && !pendingDeathRef.current && livesRef.current > 0) {
          hitFlashRef.current = 0.2;
          pendingDeathRef.current = { ...frogRef.current };
        }
      }
      if (safeFlashRef.current > 0) safeFlashRef.current -= dtSim;
      if (hitFlashRef.current > 0) hitFlashRef.current -= dtSim;
      splashesRef.current = splashesRef.current
        .map((s) => ({ ...s, t: s.t + dtSim }))
        .filter((s) => s.t < RIPPLE_DURATION);

      if (!isPaused && pendingDeathRef.current) {
        if (hitFlashRef.current <= 0) {
          loseLife(pendingDeathRef.current);
          alignFrogToStart();
          pendingDeathRef.current = null;
        }
      } else if (!isPaused) {
        const carResult = updateCars(carsRef.current, frogRef.current, dtSim);
        carsRef.current = carResult.lanes;
        const logResult = updateLogs(logsRef.current, frogRef.current, dtSim);
        logsRef.current = logResult.lanes;
        frogRef.current = logResult.frog;
        if (carResult.dead) {
          hitFlashRef.current = 0.2;
          pendingDeathRef.current = { ...frogRef.current };
        } else if (
          logResult.dead ||
          frogRef.current.x < 0 ||
          frogRef.current.x >= GRID_WIDTH
        ) {
          loseLife(frogRef.current);
          alignFrogToStart();
        } else {
          const padResult = handlePads(frogRef.current, padsRef.current);
          padsRef.current = padResult.pads;
          if (padResult.dead) {
            loseLife(frogRef.current);
            alignFrogToStart();
          } else if (padResult.levelComplete) {
            setStatus('Level Complete!');
            setScore((s) => s + 100);
            playTone(880, 0.2);
            logEvent({
              category: 'Frogger',
              action: 'level_complete',
              value: levelRef.current,
            });
            const newLevel = levelRef.current + 1;
            setLevel(newLevel);
            logEvent({
              category: 'Frogger',
              action: 'level_start',
              value: newLevel,
            });
            setPads(PAD_POSITIONS.map(() => false));
            reset(false, difficulty, newLevel);
            deathStreakRef.current = 0;
            alignFrogToStart();
          } else if (padResult.padHit) {
            setScore((s) => s + 100);
            setPads([...padsRef.current]);
            playTone(660, 0.1);
            deathStreakRef.current = 0;
            alignFrogToStart();
          }
        }
      }

      renderFroggerFrame(
        ctx,
        {
          frog: frogRef.current,
          cars: carsRef.current,
          logs: logsRef.current,
          pads: padsRef.current,
        },
        {
          ripple: rippleRef.current,
          lighting: lightingRef.current,
          splashes: splashesRef.current,
          safeFlash: safeFlashRef.current,
          hitFlash: hitFlashRef.current,
          frogAnimation: frogAnimationRef.current,
        },
        {
          colors: SKINS[skin],
          sprite: colorMode === 'vibrant' ? frogSprite.current : null,
          reduceMotion: reduceMotionRef.current,
          showHitboxes,
          paused: pausedRef.current,
          status: statusRef.current,
          timeLeft: timeRef.current,
          gradientCache: gradientCacheRef.current,
          showPauseOverlay: false,
        },
      );

      if (livesRef.current) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [
    alignFrogToStart,
    canvasRef,
    difficulty,
    paused,
    lives,
    isFocused,
    loseLife,
    playTone,
    reset,
    showHitboxes,
    colorMode,
    skin,
  ]);

  useEffect(() => {
    if (score >= nextLife.current) {
      setLives((l) => l + 1);
      nextLife.current += 500;
    }
  }, [score]);

  const mobileControls = [
    null,
    { dx: 0, dy: -1, label: '↑' },
    null,
    { dx: -1, dy: 0, label: '←' },
    null,
    { dx: 1, dy: 0, label: '→' },
    null,
    { dx: 0, dy: 1, label: '↓' },
    null,
  ];

  const activeColors = SKINS[skin];
  const hudText = activeColors.hudText || '#e2e8f0';
  const timerSeconds = Math.max(0, Math.ceil(timeLeft));
  const availableSkinList = useMemo(
    () =>
      SKIN_GROUPS[colorMode] && SKIN_GROUPS[colorMode].length
        ? SKIN_GROUPS[colorMode]
        : Object.keys(SKINS),
    [colorMode],
  );
  const selectClasses =
    'px-3 py-1.5 rounded-lg border border-slate-600/60 bg-slate-900/70 text-sm shadow focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-300 focus:ring-offset-slate-900';

  const settingsPanel = (
    <div className="space-y-4 text-sm text-slate-100">
      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide text-slate-300">
          Difficulty
        </div>
        <div className="flex gap-2">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`rounded-md border px-3 py-1 ${
                difficulty === mode
                  ? 'border-white/80 text-white'
                  : 'border-slate-500 text-slate-300'
              }`}
              onClick={() => {
                setDifficulty(mode);
                if (mode === difficulty) reset(true, mode);
              }}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide text-slate-300">
          Palette
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label
            htmlFor="frogger-color-mode"
            className="flex flex-col gap-1 text-xs uppercase tracking-wide text-slate-300"
          >
            Mode
            <select
              id="frogger-color-mode"
              className={selectClasses}
              value={colorMode}
              onChange={(e) => {
                const mode = e.target.value as SkinGroup;
                setColorMode(mode);
              }}
            >
              <option value="vibrant">Vibrant</option>
              <option value="accessible">Accessible</option>
            </select>
          </label>
          <label
            htmlFor="frogger-skin"
            className="flex flex-col gap-1 text-xs uppercase tracking-wide text-slate-300"
          >
            Theme
            <select
              id="frogger-skin"
              className={selectClasses}
              value={skin}
              onChange={(e) => setSkin(e.target.value as SkinName)}
            >
              {availableSkinList.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <button type="button" onClick={() => setSkin(getRandomSkin(colorMode))}
          className="rounded-md bg-slate-700 px-3 py-2 text-sm">Random theme</button>
        <div className="text-xs uppercase tracking-wide text-slate-300">Audio</div>
        <button
          type="button"
          className={`rounded-md border px-3 py-1 ${
            soundEnabled ? 'border-white/80 text-white' : 'border-slate-500 text-slate-300'
          }`}
          onClick={() => setSoundEnabled((s) => !s)}
        >
          Sound: {soundEnabled ? 'On' : 'Off'}
        </button>
        <label
          htmlFor="frogger-volume"
          className="flex flex-col gap-1 text-xs uppercase tracking-wide text-slate-300"
        >
          Volume
          <input
            id="frogger-volume"
            type="range"
            min={0}
            max={100}
            aria-label="Sound volume"
            value={Math.round(soundVolume * 100)}
            onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
          />
        </label>
      </div>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wide text-slate-300">
          Accessibility
        </div>
        <button
          type="button"
          className={`rounded-md border px-3 py-1 ${
            showHitboxes ? 'border-white/80 text-white' : 'border-slate-500 text-slate-300'
          }`}
          onClick={() => setShowHitboxes((h) => !h)}
        >
          Hitboxes: {showHitboxes ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          className={`rounded-md border px-3 py-1 ${
            slowTime ? 'border-white/80 text-white' : 'border-slate-500 text-slate-300'
          }`}
          onClick={() => setSlowTime((s) => !s)}
        >
          Time: {slowTime ? 'Slow' : 'Normal'}
        </button>
      </div>

      <div className="border-t border-slate-700/80 pt-3">
        <button
          type="button"
          className="rounded-md border border-slate-500 px-3 py-1 text-slate-200"
          onClick={() => reset(true)}
        >
          New Game
        </button>
      </div>
    </div>
  );

  const pauseHotkeys = Object.values(mapping).includes(' ') ? [mapping.pause] : [mapping.pause, ' '];
  const restartHotkeys = [mapping.restart];

  return (
    <GameLayout
      gameId="frogger"
      score={score}
      highScore={highScore}
      lives={lives}
      stage={level}
      onPauseChange={setPaused}
      onRestart={() => reset(true)}
      pauseHotkeys={pauseHotkeys}
      restartHotkeys={restartHotkeys}
      settingsPanel={settingsPanel}
      isFocused={isFocused}
    >
      <div id="frogger-container" className={styles.field}>
        <div className={styles.river}>
          <canvas
            ref={canvasRef}
            width={GRID_WIDTH * CELL_SIZE}
            height={GRID_HEIGHT * CELL_SIZE}
            className="block touch-none rounded-xl"
            role="img"
            aria-label="Frogger playfield"
          />
          {!lives && (
            <div role="status" className={styles.end}>
              <strong>Game Over</strong>
              <button type="button" onClick={() => reset(true)}>Play again</button>
            </div>
          )}
        </div>
        <div className={styles.guide}>
          <div className={styles.meter}>
            <span>Goals <b>{goals}/{PAD_POSITIONS.length}</b></span>
            <span>Time <b className={timerSeconds <= 10 ? 'text-red-300' : ''}>{timerSeconds}s</b></span>
          </div>
          <p>Ride the logs and hop onto each glowing pad.</p>
          <div className={styles.pad}>
            {mobileControls.map((control, index) =>
              control ? (
                <button
                  key={control.label}
                  aria-label={control.dy ? (control.dy < 0 ? 'Hop up' : 'Hop down') : (control.dx < 0 ? 'Hop left' : 'Hop right')}
                  style={{ color: hudText }}
                  disabled={!lives}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    startHold(control.dx, control.dy);
                  }}
                  onPointerUp={endHold}
                  onPointerCancel={endHold}
                  onLostPointerCapture={endHold}
                  onClick={(event) => {
                    if (!event.detail) moveFrog(control.dx, control.dy);
                  }}
                >
                  {control.label}
                </button>
              ) : (
                <div key={`spacer-${index}`} aria-hidden="true" />
              ),
            )}
          </div>
        </div>
      </div>
    </GameLayout>
  );
};

export default Frogger;

export { makeRng, initLane, updateCars, updateLogs, handlePads } from './engine';
export { PAD_POSITIONS } from './types';
export { carLaneDefs, logLaneDefs, rampLane } from '../../../apps/games/frogger/config';
export { clampDelta } from './engine';
