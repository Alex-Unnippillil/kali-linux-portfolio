import arcadeCss from './compactArcade.module.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TILE_SIZE, cameraDefaults, parseLevel, step } from '../../games/platformer/logic';
import { loadPlatformerPBs, savePlatformerPBs, updatePB } from '../../games/platformer/bestTimes';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import { consumeGameKey, shouldHandleGameKey } from '../../utils/gameInput';

// Level definitions are data driven: edit the string arrays to tweak layouts or add more.
// Each row must share the same width. Tokens: # solid, . empty, S spawn, G goal, ^ spikes, C coin, M moving platform.
const LEVELS = [
  {
    name: 'Training Grounds',
    grid: [
      '######################',
      '#....................#',
      '#............C.......#',
      '#....................#',
      '#.....C......###.....#',
      '#..................G.#',
      '#.........###.....####',
      '#....................#',
      '#..S..###......C.....#',
      '#.............###....#',
      '######################',
    ],
  },
  {
    name: 'Factory Lift',
    grid: [
      '########################',
      '#......................#',
      '#....C.................#',
      '#...........M..........#',
      '#..................^...#',
      '#......###......#####..#',
      '#..................C..G#',
      '#..S.......^...........#',
      '#............###.......#',
      '#......................#',
      '########################',
    ],
  },
];

const PLAYER_SIZE = { w: 20, h: 28 };
const FIXED_DT = 1 / 60;
const RENDER_SCALE = 1; // canvas is scaled via CSS; internal resolution stays stable.

export function createInitialState(levelIndex) {
  const levelDef = LEVELS[levelIndex % LEVELS.length];
  const parsed = parseLevel(levelDef.grid);
  return {
    levelIndex,
    levelName: levelDef.name,
    state: {
      level: parsed,
      player: {
        x: parsed.spawn.x + (TILE_SIZE - PLAYER_SIZE.w) / 2,
        y: parsed.spawn.y + (TILE_SIZE - PLAYER_SIZE.h),
        w: PLAYER_SIZE.w,
        h: PLAYER_SIZE.h,
        vx: 0,
        vy: 0,
        onGround: false,
        onPlatformId: null,
        facing: 1,
      },
      time: 0,
      coinsCollected: 0,
      deaths: 0,
      status: 'running',
      respawnTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      camera: {
        x: Math.max(cameraDefaults.deadZoneWidth * 1.5, parsed.spawn.x),
        y: Math.min((parsed.height * TILE_SIZE) - cameraDefaults.deadZoneHeight * 1.5, parsed.spawn.y),
      },
      shake: { time: 0, magnitude: 0 },
    },
  };
}

function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const ms = Math.floor((seconds - whole) * 1000)
    .toString()
    .padStart(3, '0');
  const mins = Math.floor(whole / 60)
    .toString()
    .padStart(2, '0');
  const secs = (whole % 60).toString().padStart(2, '0');
  return `${mins}:${secs}.${ms}`;
}

function formatMs(ms) {
  return formatTime(ms / 1000);
}

export default function PlatformerApp({ windowMeta } = {}) {
  const isFocused = windowMeta?.isFocused ?? true;
  const isTouch = useIsTouchDevice();
  const canvasRef = useRef(null);
  const requestRef = useRef(null);
  const lastTimeRef = useRef(0);
  const accumulatorRef = useRef(0);
  const pausedRef = useRef(false);
  const focusPausedRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const inputRef = useRef({ left: false, right: false, jumpHeld: false, jumpPressed: false, jumpReleased: false });
  const prevSnapshotRef = useRef(null);
  const lastStatusRef = useRef('running');
  const uiUpdateRef = useRef(0);
  const levelIndexRef = useRef(0);
  const [ui, setUi] = useState({
    level: LEVELS[0].name,
    time: 0,
    coins: { collected: 0, total: 0 },
    deaths: 0,
    status: 'running',
    paused: false,
  });
  const [pbForLevel, setPbForLevel] = useState(null);
  const [lastRunSummary, setLastRunSummary] = useState(null);
  const [isNewPB, setIsNewPB] = useState(false);

  const sessionRef = useRef(null);
  if (!sessionRef.current) sessionRef.current = createInitialState(0);

  const resizeCanvas = useMemo(
    () =>
      () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
        // The camera clamps against a logical 480 x 270 viewport. Using the
        // entire level as the backing store left blank margins while scrolling.
        canvas.width = cameraDefaults.deadZoneWidth * 3 * dpr * RENDER_SCALE;
        canvas.height = cameraDefaults.deadZoneHeight * 3 * dpr * RENDER_SCALE;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.setTransform(dpr * RENDER_SCALE, 0, 0, dpr * RENDER_SCALE, 0, 0);
      },
    []
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotionRef.current = mq.matches;
    const handler = (event) => {
      reduceMotionRef.current = event.matches;
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const snapshot = useCallback((state) => ({
    player: { ...state.player },
    camera: { ...state.camera },
    level: state.level,
    coinsCollected: state.coinsCollected,
    deaths: state.deaths,
    status: state.status,
    time: state.time,
    shake: { ...state.shake },
  }), []);

  const drawBackdrop = useCallback((ctx, level, camX, factory) => {
    const width = level.width * TILE_SIZE;
    const height = level.height * TILE_SIZE;
    // Use the same pixel grid as the level and keep the silhouettes subdued
    // so every solid landing surface can have a bright, uninterrupted edge.
    const colors = factory
      ? ['#131d35', '#233757', '#414775', '#785279', '#b06376', '#e08e72']
      : ['#101534', '#182453', '#273c6e', '#38568a', '#387699', '#479da5'];
    ctx.save();
    ctx.translate(Math.round((camX - 240) * 0.45), 0);
    colors.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, i * 48, width, height - i * 48);
    });
    ctx.fillStyle = '#cbeafe';
    for (let i = 0; i < 42; i += 1) {
      ctx.fillRect((i * 113) % width, 40 + (i * i * 3) % 136, 2, i % 3 ? 1 : 2);
    }
    const mx = factory ? 167 : 315;
    ctx.fillStyle = factory ? '#ffc896' : '#d5f4fa';
    ctx.beginPath();
    ctx.arc(mx, 126, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = factory ? '#e3a073' : '#b2d7eb';
    for (let i = 0; i < 3; i += 1) ctx.fillRect(mx - 32, 132 + i * 7, 64, i + 1);
    for (let i = 0; i < 22; i += 1) {
      const x = i * 38;
      const y = 176 + (i * 47) % 98;
      ctx.fillStyle = factory ? '#523962' : '#294670';
      ctx.fillRect(x, y, 36, height - y);
      ctx.fillRect(x + 8, y - 9, 19, 9);
      ctx.fillStyle = factory ? '#ffc79780' : '#85e5f557';
      for (let j = 0; j < 6; j += 1) {
        ctx.fillRect(x + 4 + (j % 3) * 10, y + 8 + Math.floor(j / 3) * 10, 5, 4);
      }
    }
    ctx.restore();
    for (let i = 0; i < 16; i += 1) {
      const x = i * 52;
      const y = 242 + (i * 37) % 52;
      ctx.fillStyle = factory ? '#302748' : '#19304d';
      ctx.fillRect(x, y, 52, height - y);
      ctx.fillRect(x + 8, y - 8, 4, 8);
      ctx.fillStyle = '#93a6ce';
      ctx.fillRect(x + 8, y - 10, 4, 2);
    }
  }, []);

  const drawTiles = useCallback((ctx, level, time, factory) => {
    for (let y = 0; y < level.height; y += 1) {
      for (let x = 0; x < level.width; x += 1) {
        const tile = level.tiles[y][x];
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        if (tile === 1) {
          ctx.fillStyle = '#0b1226';
          ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          ctx.fillStyle = '#202e48';
          ctx.fillRect(px + 1, py + 1, 30, 27);
          ctx.fillStyle = '#354769';
          ctx.fillRect(px + 4, py + 11, 24, 2);
          ctx.fillRect(px + 4, py + 16, 12, 2);
          if (y > 0 && level.tiles[y - 1][x] !== 1) {
            ctx.fillStyle = factory ? '#aa4a25' : '#0f766e';
            ctx.fillRect(px, py, 32, 8);
            ctx.fillStyle = factory ? '#fbbf24' : '#5eead4';
            ctx.fillRect(px, py, 32, 4);
          }
        } else if (tile === 2) {
          for (const sign of [-1, 1]) {
            ctx.fillStyle = sign === -1 ? '#fecdd3' : '#f43f5e';
            ctx.beginPath();
            ctx.moveTo(px + 16, py);
            ctx.lineTo(px + 16 + sign * 16, py + 32);
            ctx.lineTo(px + 16, py + 32);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#be123c';
          ctx.fillRect(px, py + 28, 32, 4);
        } else if (tile === 3) {
          const lift = Math.round(Math.sin(time * 4 + x) * 2);
          ctx.fillStyle = '#b45309';
          ctx.beginPath();
          ctx.arc(px + 16, py + 17 + lift, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(px + 16, py + 15 + lift, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff6bd';
          ctx.fillRect(px + 13, py + 8 + lift, 6, 2);
          ctx.fillRect(px + 14, py + 11 + lift, 4, 9);
        } else if (tile === 4) {
          ctx.fillStyle = '#052f36';
          ctx.fillRect(px, py, 32, 32);
          ctx.fillStyle = '#5cffac';
          ctx.fillRect(px, py, 32, 3);
          ctx.fillRect(px, py, 3, 32);
          ctx.fillRect(px + 29, py, 3, 32);
          ctx.fillRect(px + 8, py + 14, 12, 4);
          ctx.beginPath();
          ctx.moveTo(px + 17, py + 8);
          ctx.lineTo(px + 25, py + 16);
          ctx.lineTo(px + 17, py + 24);
          ctx.fill();
        }
      }
    }
  }, []);

  const drawPlatforms = useCallback((ctx, platforms) => {
    platforms.forEach((p) => {
      ctx.fillStyle = '#312e81';
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = '#d8b4fe';
      ctx.fillRect(p.x, p.y, p.width, 4);
      for (let i = 4; i < p.width; i += 12) ctx.fillRect(p.x + i, p.y + 8, 6, 3);
    });
  }, []);

  const drawPlayer = useCallback((ctx, x, y, player, time) => {
    ctx.save();
    ctx.translate(Math.round(x) + (player.facing < 0 ? PLAYER_SIZE.w : 0), Math.round(y));
    if (player.facing < 0) ctx.scale(-1, 1);
    const stride = player.onGround && Math.abs(player.vx) > 8 ? Math.round(Math.sin(time * 22) * 2) : 0;
    ctx.fillStyle = '#0c1836';
    ctx.fillRect(2, 1, 16, 24);
    ctx.fillRect(1 + stride, 23, 7, 5);
    ctx.fillRect(12 - stride, player.onGround ? 23 : 20, 7, 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(3, 15, 14, 8);
    ctx.fillStyle = '#ff6474';
    ctx.fillRect(-6, 14 + stride, 8, 3);
    ctx.fillRect(1, 13, 16, 4);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 3, 20, 10);
    ctx.fillRect(3, 0, 14, 14);
    ctx.fillStyle = '#132540';
    ctx.fillRect(5, 4, 15, 7);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(9, 6, 2, 3);
    ctx.fillRect(16, 6, 2, 3);
    ctx.restore();
  }, []);

  const draw = useCallback((ctx, alpha) => {
    const current = sessionRef.current.state;
    const previous = prevSnapshotRef.current || current;
    const interp = (a, b) => a + (b - a) * alpha;
    const playerX = interp(previous.player.x, current.player.x);
    const playerY = interp(previous.player.y, current.player.y);
    const camX = interp(previous.camera.x, current.camera.x);
    const camY = interp(previous.camera.y, current.camera.y);
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const scale = dpr * RENDER_SCALE;
    const shakeMag = reduceMotionRef.current ? 0 : current.shake.magnitude * (current.shake.time > 0 ? current.shake.time / 0.2 : 0);
    const shakeX = shakeMag ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeY = shakeMag ? (Math.random() - 0.5) * shakeMag : 0;

    ctx.save();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = '#0c0f17';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.translate(-camX + ctx.canvas.width / (2 * scale), -camY + ctx.canvas.height / (2 * scale));
    ctx.translate(shakeX, shakeY);

    const clock = reduceMotionRef.current ? 0 : current.time;
    const factory = sessionRef.current.levelIndex === 1;
    drawBackdrop(ctx, current.level, camX, factory);
    drawTiles(ctx, current.level, clock, factory);
    drawPlatforms(ctx, current.level.platforms);
    drawPlayer(ctx, playerX, playerY, current.player, clock);
    ctx.restore();
  }, [drawBackdrop, drawPlatforms, drawPlayer, drawTiles]);

  const syncUi = useCallback((timeMs) => {
    if (timeMs - uiUpdateRef.current < 120) return;
    const { state } = sessionRef.current;
    setUi({
      level: sessionRef.current.levelName,
      time: state.time,
      coins: { collected: state.coinsCollected, total: state.level.coins },
      deaths: state.deaths,
      status: state.status,
      paused: pausedRef.current,
    });
    uiUpdateRef.current = timeMs;
  }, []);

  const syncCompletion = useCallback((state) => {
    if (lastStatusRef.current === 'complete' || state.status !== 'complete') {
      lastStatusRef.current = state.status;
      return;
    }

    const runStats = {
      timeMs: Math.round(state.time * 1000),
      deaths: state.deaths,
      coins: state.coinsCollected,
    };
    const { bestForLevel, differenceMs, isNewPB: newPB } = updatePB(levelIndexRef.current, runStats);
    setLastRunSummary({ ...runStats, differenceMs });
    setPbForLevel(bestForLevel);
    setIsNewPB(newPB);
    lastStatusRef.current = state.status;
  }, []);

  const restartLevel = useCallback(() => {
    const currentLevel = sessionRef.current.levelIndex;
    const fresh = createInitialState(currentLevel);
    pausedRef.current = false;
    prevSnapshotRef.current = null;
    sessionRef.current = fresh;
    setUi((prev) => ({ ...prev, paused: false, status: 'running', time: 0, deaths: 0, coins: { collected: 0, total: fresh.state.level.coins } }));
    levelIndexRef.current = currentLevel;
    lastStatusRef.current = fresh.state.status;
    setLastRunSummary(null);
    setIsNewPB(false);
    accumulatorRef.current = 0;
    lastTimeRef.current = 0;
    resizeCanvas();
  }, [resizeCanvas]);

  const nextLevel = useCallback(() => {
    const nextIndex = (sessionRef.current.levelIndex + 1) % LEVELS.length;
    const fresh = createInitialState(nextIndex);
    prevSnapshotRef.current = null;
    sessionRef.current = fresh;
    setUi((prev) => ({ ...prev, paused: false, status: 'running', time: 0, deaths: 0 }));
    levelIndexRef.current = nextIndex;
    lastStatusRef.current = fresh.state.status;
    setLastRunSummary(null);
    setIsNewPB(false);
    const allPBs = loadPlatformerPBs();
    setPbForLevel(allPBs[String(nextIndex)] || null);
    accumulatorRef.current = 0;
    lastTimeRef.current = 0;
    pausedRef.current = false;
    resizeCanvas();
  }, [resizeCanvas]);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setUi((prev) => ({ ...prev, paused: pausedRef.current }));
  }, []);

  const resetPbForLevel = useCallback(() => {
    const allPBs = loadPlatformerPBs();
    delete allPBs[String(levelIndexRef.current)];
    savePlatformerPBs(allPBs);
    setPbForLevel(null);
    setIsNewPB(false);
  }, []);

  useEffect(() => {
    const allPBs = loadPlatformerPBs();
    const currentLevel = sessionRef.current.levelIndex;
    levelIndexRef.current = currentLevel;
    setPbForLevel(allPBs[String(currentLevel)] || null);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const handleResize = () => {
      resizeCanvas();
      const ctx = canvas.getContext('2d');
      if (ctx) draw(ctx, 1);
    };
    handleResize();
    const release = () => {
      Object.assign(inputRef.current, { left: false, right: false, jumpPressed: false, jumpReleased: false, jumpHeld: false });
      lastTimeRef.current = 0;
    };
    window.addEventListener('blur', release);
    window.addEventListener('resize', handleResize);

    const handleKeyDown = (e) => {
      if (!shouldHandleGameKey(e, { isFocused })) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) consumeGameKey(e);
      if (e.repeat) return;
      if (pausedRef.current && !['KeyR', 'KeyP', 'Escape'].includes(e.code)) return;
      if (['KeyA', 'ArrowLeft'].includes(e.code)) inputRef.current.left = true;
      if (['KeyD', 'ArrowRight'].includes(e.code)) inputRef.current.right = true;
      if (['Space', 'KeyW', 'ArrowUp'].includes(e.code)) {
        if (!inputRef.current.jumpHeld) inputRef.current.jumpPressed = true;
        inputRef.current.jumpHeld = true;
      }
      if (e.code === 'KeyR') {
        consumeGameKey(e);
        restartLevel();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        consumeGameKey(e);
        togglePause();
      }
    };

    const handleKeyUp = (e) => {
      if (['KeyA', 'ArrowLeft'].includes(e.code)) inputRef.current.left = false;
      if (['KeyD', 'ArrowRight'].includes(e.code)) inputRef.current.right = false;
      if (['Space', 'KeyW', 'ArrowUp'].includes(e.code)) {
        if (inputRef.current.jumpHeld) inputRef.current.jumpReleased = true;
        inputRef.current.jumpHeld = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Fixed-step simulation with an accumulator keeps physics identical across refresh rates.
    // Rendering interpolates between the previous and current snapshot for smooth movement without extra React renders.
    const frame = (time) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (pausedRef.current) return;

      if (!lastTimeRef.current) lastTimeRef.current = time;
      let delta = (time - lastTimeRef.current) / 1000;
      lastTimeRef.current = time;
      delta = Math.min(delta, 0.25);
      accumulatorRef.current += delta;

      const fixedInput = inputRef.current;
      const followLerp = reduceMotionRef.current ? 0.06 : 0.12;

      while (accumulatorRef.current + 1e-10 >= FIXED_DT) {
        prevSnapshotRef.current = snapshot(sessionRef.current.state);
        sessionRef.current.state = step(sessionRef.current.state, fixedInput, FIXED_DT, followLerp);
        syncCompletion(sessionRef.current.state);
        accumulatorRef.current -= FIXED_DT;
        fixedInput.jumpPressed = false;
        fixedInput.jumpReleased = false;
      }

      draw(ctx, accumulatorRef.current / FIXED_DT);
      if (sessionRef.current.state.status === 'complete') {
        uiUpdateRef.current = 0;
        syncUi(time);
        return;
      }
      syncUi(time);
      requestRef.current = requestAnimationFrame(frame);
    };

    if (isFocused && !ui.paused && ui.status !== 'complete') requestRef.current = requestAnimationFrame(frame);

    return () => {
      release();
      window.removeEventListener('blur', release);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
    };
  }, [draw, isFocused, resizeCanvas, restartLevel, snapshot, syncCompletion, syncUi, togglePause, ui.paused, ui.status]);

  useEffect(() => {
    if (!isFocused && !pausedRef.current) {
      focusPausedRef.current = true;
      pausedRef.current = true;
      setUi((prev) => ({ ...prev, paused: true }));
      return;
    }
    if (isFocused && focusPausedRef.current) {
      focusPausedRef.current = false;
      pausedRef.current = false;
      setUi((prev) => ({ ...prev, paused: false }));
    }
  }, [isFocused]);

  const handleJumpTap = (event) => {
    if (!isFocused || pausedRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    inputRef.current.jumpPressed = true;
    inputRef.current.jumpHeld = true;
  };

  const handleJumpRelease = () => {
    inputRef.current.jumpHeld = false;
    inputRef.current.jumpReleased = true;
  };

  return (
    <div className={`${arcadeCss.surface} relative w-full h-full min-w-0 flex flex-col overflow-auto bg-slate-950 text-slate-100`}>
      <div className={`${arcadeCss.runnerStats} flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs bg-slate-900 border-b border-slate-800`}>
        <div className="font-semibold">{ui.level}</div>
        <div>Time: {formatTime(ui.time)}</div>
        <div>
          Coins: {ui.coins.collected}/{ui.coins.total}
        </div>
        <div>Deaths: {ui.deaths}</div>
        <div>PB: {pbForLevel ? formatMs(pbForLevel.bestTimeMs) : '--:--.---'}</div>
        <div>Status: {ui.status === 'complete' ? 'Complete' : ui.paused ? 'Paused' : 'Running'}</div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={restartLevel}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            Restart
          </button>
          <button
            type="button"
            onClick={togglePause}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700"
          >
            {ui.paused ? 'Resume' : 'Pause'}
          </button>
          {ui.status === 'complete' && (
            <button
              type="button"
              onClick={nextLevel}
              className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600"
            >
              {levelIndexRef.current === LEVELS.length - 1 ? 'Play Again' : 'Next Level'}
            </button>
          )}
        </div>
      </div>
      <div className={`${arcadeCss.runnerField} flex min-h-44 min-w-0 flex-1 items-center justify-center p-2`}>
        <div
          className="relative h-full w-full max-w-5xl overflow-hidden rounded border border-slate-800 bg-slate-900"
        >
          <canvas
            ref={canvasRef}
            className="h-full w-full touch-none select-none rounded object-contain"
            style={{ imageRendering: 'pixelated' }}
            role="img"
            aria-label="Platformer playfield"
            onPointerDown={isTouch ? handleJumpTap : undefined}
            onPointerUp={isTouch ? handleJumpRelease : undefined}
            onPointerCancel={isTouch ? handleJumpRelease : undefined}
          />
          <div className={`${arcadeCss.runnerHint} pointer-events-none absolute bottom-1 left-1 max-w-full rounded bg-slate-950/90 px-2 py-1 text-xs text-slate-100`}>
            {isTouch ? 'Jump to the green exit →' : '← → or A/D to move · Space, W or ↑ to jump · Reach the green exit →'}
          </div>
          {ui.status === 'complete' && lastRunSummary && (
            <div className="absolute inset-0 grid place-items-center overflow-auto bg-slate-950/70 p-3">
              <div className="w-full max-w-sm rounded border border-slate-700 bg-slate-900/95 p-4 text-xs text-slate-100 shadow-xl">
                <div className="text-base font-semibold">Level Complete</div>
                {isNewPB && (
                  <div className="mt-2 inline-block rounded bg-emerald-900/80 px-2 py-1 text-[11px] font-semibold text-emerald-200">
                    New Personal Best
                  </div>
                )}
                <div className="mt-3">
                  <div className="font-semibold text-slate-300">This Run</div>
                  <div className="mt-1">Time: {formatMs(lastRunSummary.timeMs)}</div>
                  {lastRunSummary.differenceMs != null && (
                <div className="text-cyan-200">vs previous best {lastRunSummary.differenceMs >= 0 ? '+' : '−'}{formatMs(Math.abs(lastRunSummary.differenceMs))}</div>
              )}
              <div>Deaths: {lastRunSummary.deaths}</div>
                  <div>Coins: {lastRunSummary.coins}</div>
                </div>
                <div className="mt-3">
                  <div className="font-semibold text-slate-300">Personal Best</div>
                  <div className="mt-1">Time: {pbForLevel ? formatMs(pbForLevel.bestTimeMs) : '--:--.---'}</div>
                  <div>Deaths: {pbForLevel ? pbForLevel.bestDeaths : '--'}</div>
                  <div>Coins: {pbForLevel ? pbForLevel.bestCoins : '--'}</div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={nextLevel}
                    className="rounded bg-emerald-700 px-2 py-1 hover:bg-emerald-600"
                  >
                    {levelIndexRef.current === LEVELS.length - 1 ? 'Play Again' : 'Next Level'}
                  </button>
                  <button
                    type="button"
                    onClick={restartLevel}
                    className="rounded bg-slate-700 px-2 py-1 hover:bg-slate-600"
                  >
                    Replay Level
                  </button>
                  <button
                    type="button"
                    onClick={resetPbForLevel}
                    className="rounded bg-rose-800/90 px-2 py-1 hover:bg-rose-700"
                  >
                    Reset PB
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {isTouch && (
        <div className={`${arcadeCss.runnerPad} mb-1 flex flex-wrap items-center justify-center gap-2`}>
          <div className="flex touch-none gap-2 text-lg">
            <button
              type="button"
              onPointerDown={handleJumpTap}
              onPointerUp={handleJumpRelease}
              onPointerCancel={handleJumpRelease}
              className="order-last ml-6 h-12 rounded-lg bg-cyan-300 px-6 font-semibold text-slate-950 active:bg-cyan-100 focus-visible:ring"
              aria-label="Jump"
            >
              Jump ↑
            </button>
            <button
              type="button"
              onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.left = true; }}
              onPointerUp={() => { inputRef.current.left = false; }}
              onPointerCancel={() => { inputRef.current.left = false; }}
              className="h-12 w-12 rounded bg-slate-800 shadow-sm transition hover:bg-slate-700 focus:outline-none focus:ring"
              aria-label="Move left"
            >
              ←
            </button>
            <button
              type="button"
              onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.right = true; }}
              onPointerUp={() => { inputRef.current.right = false; }}
              onPointerCancel={() => { inputRef.current.right = false; }}
              className="h-12 w-12 rounded bg-slate-800 shadow-sm transition hover:bg-slate-700 focus:outline-none focus:ring"
              aria-label="Move right"
            >
              →
            </button>
          </div>
          <div className="text-xs text-slate-400">Tap the canvas or use the jump button to hop.</div>
        </div>
      )}
    </div>
  );
}
