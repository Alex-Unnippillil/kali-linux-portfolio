import arcadeCss from './compactArcade.module.css';
import styles from './lane-runner.module.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import useCanvasResize from '../../hooks/useCanvasResize';
import usePersistentState from '../../hooks/usePersistentState';
import useGameHaptics from '../../hooks/useGameHaptics';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import GameLayout from './GameLayout';
import { consumeGameKey, shouldHandleGameKey, shortGameKey } from '../../utils/gameInput';
import useSpriteFrames from './Games/common/useSpriteFrames';
import useGameLoop from './Games/common/useGameLoop';
import VirtualPad from './Games/common/VirtualPad';
import useInputMapping from './Games/common/input-remap/useInputMapping';

const GLIDER = ['glider-0', 'glider-1', 'glider-2', 'glider-3', 'glider-4'];

// Banking is cosmetic. The center always stays in the selected collision lane.
export function bankFrame(direction, seconds, reducedMotion) {
  if (reducedMotion || seconds >= 0.24) return 2;
  return 2 + Math.sign(direction) * (seconds < 0.1 ? 2 : 1);
}

const WIDTH = 300;
const HEIGHT = 500;
const LANES = 3;
const TILT_THRESHOLD = 12;
const LANE_WIDTH = WIDTH / LANES;

// World sizes (base canvas coordinates)
const PLAYER_HEIGHT = 22;
const PLAYER_Y_BOTTOM = HEIGHT - 40;
const PLAYER_Y_TOP = PLAYER_Y_BOTTOM - PLAYER_HEIGHT;
const OBSTACLE_HEIGHT = 22;
const PICKUP_SIZE = 16;
const MAX_LIVES = 5;

const BASE_SPEEDS = [100, 120, 140];
const ACCEL_BASE = 10;
const MAX_DT = 0.05;
const HIT_INVULN_SECONDS = 1.1;
const PICKUP_INTERVAL = 12;
const POST_HIT_SPAWN_DELAY = 0.6;
const PREVIEW_BARRIERS = [{ lane: 2, y: 65 }, { lane: 0, y: 130 }];

const DIFFICULTY_PRESETS = {
  easy: { speedMul: 0.9, accelMul: 0.85, spawnMul: 0.9 },
  normal: { speedMul: 1, accelMul: 1, spawnMul: 1 },
  hard: { speedMul: 1.15, accelMul: 1.15, spawnMul: 1.15 },
};

export const CURVE_PRESETS = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => Math.sqrt(t),
  'ease-in-out': (t) =>
    t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
};

// Collision helper for tests and gameplay.
// Assumes:
// - player is in a lane, with its bottom at playerY and height threshold
// - obstacles are in lanes with a fixed height threshold, positioned by their top y
export const detectCollision = (
  playerLane,
  obstacles,
  playerY = PLAYER_Y_BOTTOM,
  threshold = OBSTACLE_HEIGHT
) => {
  const playerTop = playerY - threshold;
  const playerBottom = playerY;
  return obstacles.some((o) => {
    if (o.lane !== playerLane) return false;
    const oTop = o.y;
    const oBottom = o.y + threshold;
    return oTop <= playerBottom && oBottom >= playerTop;
  });
};

export const updateScore = (score, speed, dt) => score + speed * dt;

// Requests tilt permission when required (iOS). Call from a user gesture.
export const canUseTilt = async () => {
  if (typeof window === 'undefined') return false;
  const D = window.DeviceOrientationEvent || globalThis.DeviceOrientationEvent;
  if (!D) return false;
  if (typeof D.requestPermission === 'function') {
    try {
      const res = await D.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return true;
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const validators = {
  control: (value) => ['keys', 'touch', 'tilt'].includes(value),
  difficulty: (value) => typeof value === 'string' && Object.hasOwn(DIFFICULTY_PRESETS, value),
  curve: (value) => typeof value === 'string' && Object.hasOwn(CURVE_PRESETS, value),
  sensitivity: (value) => Number.isFinite(value) && value >= 0.5 && value <= 2,
};

export function parseLaneSettings(text) {
  const parsed = JSON.parse(text);
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Invalid settings');
  const result = {};
  for (const [key, valid] of Object.entries(validators)) {
    if (!Object.hasOwn(parsed, key)) continue;
    if (!valid(parsed[key])) throw new Error('Invalid ' + key);
    result[key] = parsed[key];
  }
  if (!Object.keys(result).length) throw new Error('No settings found');
  return result;
}

// Keep at least 0.7 seconds between the first visible pixel and impact,
// including late runs. Preserve the faster outer lane at the speed limit.
export const advanceLaneSpeed = (lane, speed, acceleration, dt) =>
  Math.min(560 + lane * 20, speed + acceleration * dt);

// A tap selects the visible lane, whereas a swipe always travels one lane.
// Ignore interrupted, tiny diagonal drags and vertical scrolling gestures.
export const laneAfterGesture = (lane, dx, dy, tapFraction, ignored = lane) => {
  const distance = Math.abs(dx);
  if (distance <= 8 && Math.abs(dy) <= 8 && tapFraction >= 0 && tapFraction < 1) {
    return Math.floor(tapFraction * LANES);
  }
  if (distance < 24 || distance < Math.abs(dy)) return ignored;
  return clamp(lane + Math.sign(dx), 0, LANES - 1);
};

const LaneRunner = ({ windowMeta } = {}) => {
  const reducedMotion = usePrefersReducedMotion();
  const isFocused = windowMeta?.isFocused ?? true;
  const canvasRef = useCanvasResize(WIDTH, HEIGHT);
  const { danger, gameOver: hGameOver } = useGameHaptics();
  const fileRef = useRef(null);
  const gammaRef = useRef(0);

  // Settings (exported)
  const [settingsMessage, setSettingsMessage] = useState('');
  const isTouch = useIsTouchDevice();
  const [controlPreference, setControl] = usePersistentState('lane-runner:control', null, validators.control);
  const control = controlPreference ?? (isTouch ? 'touch' : 'keys');
  const [curve, setCurve] = usePersistentState('lane-runner:curve', 'linear', validators.curve);
  const [difficulty, setDifficulty] = usePersistentState(
    'lane-runner:difficulty',
    'normal', validators.difficulty
  );
  const [sensitivity, setSensitivity] = usePersistentState(
    'lane-runner:sensitivity',
    1, validators.sensitivity
  );

  // Score is intentionally not exported with settings.
  const [highScore, setHighScore] = usePersistentState('lane_runner_high', 0, (n) => Number.isFinite(n) && n >= 0);

  const difficultyCfg =
    DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;

  // Runtime state
  const [ready, setReady] = useState(true);
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [tiltAllowed, setTiltAllowed] = useState(false);
  const [previewAngle, setPreviewAngle] = useState(10);
  const previewLane = Math.abs(previewAngle * sensitivity) > TILT_THRESHOLD ? 1 + Math.sign(previewAngle) : 1;
  const [tiltOffset, setTiltOffset] = useState(0);

  // HUD state (throttled updates)
  const [hud, setHud] = useState({ score: 0, speed: BASE_SPEEDS[1], lives: 3 });
  const lastHudUpdateRef = useRef(0);

  // Input mapping
  const [mapping] = useInputMapping('lane-runner', {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    pause: ' ',
    restart: 'r',
  });

  // Game refs (avoid rerender per frame)
  const ctxRef = useRef(null);
  const laneRef = useRef(1);
  const bank = useRef({ lane: 1, direction: 0, at: 0 });
  const { frames, repaint } = useSpriteFrames(GLIDER);
  const obstaclesRef = useRef([]);
  const pickupsRef = useRef([]);
  const speedsRef = useRef([...BASE_SPEEDS]);
  const elapsedRef = useRef(0);
  const spawnRef = useRef(0);
  const spawnCooldownRef = useRef(0);
  const lastSpawnLaneRef = useRef(null);
  const lastSpawnAtRef = useRef(0);
  const pickupTimerRef = useRef(0);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const invulnRef = useRef(0);
  const hitFlashRef = useRef(0);
  const roadOffsetRef = useRef(0);
  const tiltValueRef = useRef(0);
  const prevTiltRef = useRef(0);
  const swipeStartRef = useRef(null);

  const resetGame = useCallback((play = false) => {
    laneRef.current = 1;
    bank.current = { lane: 1, direction: 0, at: 0 };
    obstaclesRef.current = [];
    pickupsRef.current = [];
    speedsRef.current = BASE_SPEEDS.map((s) => s * difficultyCfg.speedMul);
    elapsedRef.current = 0;
    spawnRef.current = 0;
    spawnCooldownRef.current = 0;
    lastSpawnLaneRef.current = null;
    lastSpawnAtRef.current = 0;
    pickupTimerRef.current = 0;
    scoreRef.current = 0;
    livesRef.current = 3;
    invulnRef.current = 0;
    hitFlashRef.current = 0;
    roadOffsetRef.current = 0;
    lastHudUpdateRef.current = 0;
    swipeStartRef.current = null;
    prevTiltRef.current = tiltValueRef.current;
    setHud({ score: 0, speed: speedsRef.current[1], lives: 3 });
    setReady(!play);
    setGameOver(false);
  }, [difficultyCfg.speedMul]);

  // Initialize or re-init when difficulty changes.
  useEffect(() => {
    resetGame();
  }, [resetGame]);

  // Acquire canvas context once.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctxRef.current = ctx;
  }, [canvasRef]);

  // Tilt support is NOT requested automatically (iOS requires a gesture).
  const tiltSupport = useMemo(() => {
    if (typeof window === 'undefined') {
      return { supported: false, needsPermission: false };
    }
    const D = window.DeviceOrientationEvent || globalThis.DeviceOrientationEvent;
    if (!D) return { supported: false, needsPermission: false };
    return { supported: true, needsPermission: typeof D.requestPermission === 'function' };
  }, []);

  // On browsers that do not require permission, enable tilt immediately when selected.
  useEffect(() => {
    if (control !== 'tilt') {
      setTiltAllowed(false);
      return;
    }
    if (!tiltSupport.supported) {
      setControl('keys');
      return;
    }
    if (!tiltSupport.needsPermission) {
      setTiltAllowed(true);
    }
  }, [control, setControl, tiltSupport.supported, tiltSupport.needsPermission]);

  const requestTilt = useCallback(async () => {
    const allowed = await canUseTilt();
    setTiltAllowed(allowed);
    if (!allowed) setControl('keys');
  }, [setControl]);

  const calibrateTilt = useCallback(() => {
    setTiltOffset(gammaRef.current);
    prevTiltRef.current = 0;
  }, []);

  // The first steering action both starts the race and selects the requested lane.
  const steer = useCallback((lane) => {
    if (!isFocused || paused || gameOver) return;
    laneRef.current = clamp(lane, 0, LANES - 1);
    if (ready) {
      prevTiltRef.current = tiltValueRef.current;
      setReady(false);
    }
  }, [gameOver, isFocused, paused, ready]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e) => {
      if (paused || gameOver || e.repeat || !shouldHandleGameKey(e, { isFocused })) return;
      const key = e.key;
      if (key === mapping.left) steer(laneRef.current - 1);
      else if (key === mapping.right) steer(laneRef.current + 1);
      else if (ready && key === 'Enter') steer(laneRef.current);
      else return;
      consumeGameKey(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapping.left, mapping.right, paused, gameOver, isFocused, ready, steer]);

  // Touch/swipe controls (works for mouse too).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!isFocused || paused || gameOver) return;

    const onPointerDown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      swipeStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };

    const cancelGesture = () => { swipeStartRef.current = null; };
    const onPointerUp = (e) => {
      const start = swipeStartRef.current;
      if (start?.id !== e.pointerId) return;
      cancelGesture();
      const rect = canvas.getBoundingClientRect();
      // A tap on the current lane is intentional. A vertical drag is not.
      const lane = laneAfterGesture(
        laneRef.current, e.clientX - start.x, e.clientY - start.y,
        (e.clientX - rect.left) / rect.width, null,
      );
      if (lane !== null) steer(lane);
    };

    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp, { passive: false });
    canvas.addEventListener('pointercancel', cancelGesture, { passive: false });
    return () => {
      cancelGesture();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', cancelGesture);
    };
  }, [canvasRef, isFocused, paused, gameOver, steer]);

  // Device orientation controls
  useEffect(() => {
    if (control !== 'tilt' || !tiltAllowed) return;
    const onOrientation = (e) => {
      const g = typeof e.gamma === 'number' ? e.gamma : 0;
      gammaRef.current = g;
      tiltValueRef.current = (g - tiltOffset) * sensitivity;
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [control, tiltAllowed, tiltOffset, sensitivity]);

  const draw = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;

    const lane = laneRef.current;
    const obstacles = ready ? PREVIEW_BARRIERS : obstaclesRef.current;
    const speeds = speedsRef.current;
    const invuln = invulnRef.current;
    const hitFlash = hitFlashRef.current;
    const roadOffset = roadOffsetRef.current;

    const offset = reducedMotion ? 0 : roadOffset % 48;
    const track = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    track.addColorStop(0, '#081934');
    track.addColorStop(0.6, '#161532');
    track.addColorStop(1, '#28113f');
    ctx.fillStyle = track;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // A lit rail marks the current lane even while invulnerable.
    for (let i = 0; i < LANES; i++) {
      const x = i * LANE_WIDTH;
      ctx.fillStyle = i === lane ? '#1ad7ef19' : '#00000014';
      ctx.fillRect(x + 2, 0, 96, HEIGHT);
      ctx.fillStyle = '#a384ff40';
      ctx.fillRect(x, 0, 2, HEIGHT);
      for (let y = offset - 48; y < HEIGHT; y += 48) {
        ctx.fillStyle = '#a384ff24';
        ctx.fillRect(x, y, LANE_WIDTH, 1);
        ctx.fillStyle = i === lane ? '#4fdaf0' : '#9070d6';
        ctx.fillRect(x + 1, y, 3, 11);
        ctx.fillRect(x + 96, y, 3, 11);
      }
    }

    for (const o of obstacles) {
      const x = o.lane * LANE_WIDTH + 10;
      ctx.fillStyle = '#710f34';
      ctx.fillRect(x, o.y, 80, OBSTACLE_HEIGHT);
      ctx.fillStyle = '#ff4b66';
      ctx.fillRect(x + 2, o.y + 2, 76, 16);
      ctx.fillStyle = '#ffbfaf';
      ctx.fillRect(x + 3, o.y + 1, 74, 2);
      for (let j = 0; j < 5; j++) {
        const stripe = x + 4 + j * 14;
        ctx.beginPath();
        ctx.moveTo(stripe, o.y + 17);
        ctx.lineTo(stripe + 6, o.y + 5);
        ctx.lineTo(stripe + 12, o.y + 5);
        ctx.lineTo(stripe + 6, o.y + 17);
        ctx.fillStyle = '#531434';
        ctx.fill();
      }
    }

    for (const p of pickupsRef.current) {
      const x = (p.lane + 0.5) * LANE_WIDTH;
      ctx.fillStyle = '#1dcb87';
      ctx.fillRect(x - 22, p.y, 44, PICKUP_SIZE);
      ctx.fillStyle = '#adffd8';
      ctx.fillRect(x - 22, p.y, 44, 2);
      ctx.fillStyle = '#071f23';
      ctx.fillRect(x - 2, p.y + 3, 4, 11);
      ctx.fillRect(x - 6, p.y + 7, 12, 3);
    }

    ctx.save();
    ctx.translate((lane + 0.5) * LANE_WIDTH, PLAYER_Y_TOP);
    const elapsed = elapsedRef.current;
    if (bank.current.lane !== lane) {
      bank.current = { lane, direction: lane - bank.current.lane, at: elapsed };
    }
    const frame = bankFrame(bank.current.direction, elapsed - bank.current.at, reducedMotion);
    const model = frames.current[frame] || frames.current[2];
    const plume = ready || reducedMotion ? 27 : 32 + 5 * Math.sin(elapsed * 29);
    const exhaust = ctx.createLinearGradient(0, 16, 0, 16 + plume);
    exhaust.addColorStop(0, '#5cffff');
    exhaust.addColorStop(1, '#8b56ff00');
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = exhaust;
      ctx.fillRect(19, 17, 10, plume);
      if (model) {
        ctx.fillStyle = '#d7ffff';
        ctx.fillRect(22, 19, 4, plume * .25);
        ctx.restore();
        continue;
      }
      ctx.fillStyle = '#1db5e0';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(39, 14);
      ctx.lineTo(36, 22);
      ctx.lineTo(0, 16);
      ctx.fill();
      ctx.fillStyle = '#a9f9ff';
      ctx.fillRect(19, 14, 11, 4);
      ctx.restore();
    }
    if (model) {
      ctx.drawImage(model, -42, -23, 84, 69);
    } else {
      ctx.fillStyle = '#e5ffff';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(12, 21);
      ctx.lineTo(0, 17);
      ctx.lineTo(-12, 21);
      ctx.fill();
      ctx.fillStyle = '#0e3167';
      ctx.fillRect(-3, 8, 6, 6);
    }
    if (invuln > 0) {
      ctx.strokeStyle = '#a3fffa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 11, 44, 22, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    if (hitFlash > 0 && !reducedMotion) {
      ctx.fillStyle = `rgba(252,76,125,${0.17 * hitFlash})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < LANES; i++) {
      ctx.fillStyle = '#061024e6';
      ctx.fillRect(i * LANE_WIDTH + 30, 0, 40, 21);
      ctx.fillStyle = i === lane ? '#82f6ff' : '#d3c6ff';
      ctx.fillText(String(Math.round(speeds[i])), i * LANE_WIDTH + 50, 15);
    }
  }, [frames, ready, reducedMotion]);

  useEffect(() => {
    repaint.current = draw;
    return () => { repaint.current = null; };
  }, [draw, repaint]);

  const getAvailableLanes = useCallback((obstacles, minDistance) => {
    const lanes = [];
    for (let i = 0; i < LANES; i += 1) {
      const blocked = obstacles.some(
        (o) => o.lane === i && o.y < minDistance
      );
      if (!blocked) lanes.push(i);
    }
    return lanes;
  }, []);

  const pickSpawnLane = useCallback(
    (obstacles, minDistance) => {
      const candidates = getAvailableLanes(obstacles, minDistance);
      const pool = candidates.length ? candidates : [0, 1, 2];
      const lastLane = lastSpawnLaneRef.current;
      const timeSinceLast = elapsedRef.current - lastSpawnAtRef.current;
      const filtered =
        pool.length > 1 && lastLane !== null && timeSinceLast < 1.4
          ? pool.filter((lane) => lane !== lastLane)
          : pool;
      return filtered[Math.floor(Math.random() * filtered.length)];
    },
    [getAvailableLanes]
  );

  // Core game loop
  useGameLoop(
    (dtRaw) => {
      if (gameOver || livesRef.current <= 0) return;
      const dt = clamp(dtRaw, 0, MAX_DT);

      elapsedRef.current += dt;
      spawnRef.current += dt;

      // Curve influences how quickly the game ramps.
      const t = Math.min(elapsedRef.current / 60, 1);
      const curveFn = CURVE_PRESETS[curve] || CURVE_PRESETS.linear;
      const c = curveFn(t);

      // Speed ramps up over time.
      const accel = ACCEL_BASE * difficultyCfg.accelMul * (1 + c);
      const speeds = speedsRef.current;
      for (let i = 0; i < speeds.length; i += 1) {
        speeds[i] = advanceLaneSpeed(i, speeds[i], accel, dt);
      }

      // Road offset for dashes
      roadOffsetRef.current += dt * speeds[laneRef.current] * 0.45;

      // Obstacles advance
      const obstacles = obstaclesRef.current;
      for (const o of obstacles) {
        o.y += speeds[o.lane] * dt;
      }
      obstaclesRef.current = obstacles.filter((o) => o.y < HEIGHT + OBSTACLE_HEIGHT);

      // Pickups advance
      const pickups = pickupsRef.current;
      for (const p of pickups) {
        p.y += speeds[p.lane] * dt;
      }
      pickupsRef.current = pickups.filter((p) => p.y < HEIGHT + PICKUP_SIZE);

      // Spawn new obstacles
      const baseGap = 1.05 / difficultyCfg.spawnMul;
      const gap = Math.max(0.35, baseGap - c * 0.55);
      spawnCooldownRef.current = Math.max(0, spawnCooldownRef.current - dt);
      if (spawnRef.current >= gap && spawnCooldownRef.current <= 0) {
        const lane = pickSpawnLane(
          obstaclesRef.current,
          OBSTACLE_HEIGHT * 2.6
        );
        obstaclesRef.current.push({ lane, y: -OBSTACLE_HEIGHT });
        lastSpawnLaneRef.current = lane;
        lastSpawnAtRef.current = elapsedRef.current;
        spawnRef.current = 0;
      }

      // Spawn extra life pickup
      pickupTimerRef.current += dt;
      if (
        pickupTimerRef.current >= PICKUP_INTERVAL &&
        livesRef.current < MAX_LIVES
      ) {
        const lane = pickSpawnLane(
          obstaclesRef.current,
          OBSTACLE_HEIGHT * 2.2
        );
        pickupsRef.current.push({ lane, y: -PICKUP_SIZE });
        pickupTimerRef.current = 0;
      }

      // Tilt based lane changes
      if (control === 'tilt' && tiltAllowed) {
        const tilt = tiltValueRef.current;
        const prev = prevTiltRef.current;
        const threshold = TILT_THRESHOLD;
        if (tilt > threshold && prev <= threshold) {
          laneRef.current = Math.min(LANES - 1, laneRef.current + 1);
        }
        if (tilt < -threshold && prev >= -threshold) {
          laneRef.current = Math.max(0, laneRef.current - 1);
        }
        prevTiltRef.current = tilt;
      }

      // Hit state
      invulnRef.current = Math.max(0, invulnRef.current - dt);
      hitFlashRef.current = Math.max(0, hitFlashRef.current - dt * 3);

      // Collision detection
      if (invulnRef.current <= 0) {
        const collided = detectCollision(
          laneRef.current,
          obstaclesRef.current,
          PLAYER_Y_BOTTOM,
          OBSTACLE_HEIGHT
        );
        if (collided) {
          livesRef.current -= 1;
          invulnRef.current = HIT_INVULN_SECONDS;
          hitFlashRef.current = 1;
          danger();

          if (livesRef.current > 0) {
            obstaclesRef.current = [];
            pickupsRef.current = [];
            spawnRef.current = 0;
            spawnCooldownRef.current = POST_HIT_SPAWN_DELAY;
            laneRef.current = 1;
          } else {
            setGameOver(true);
            setPaused(false);
            hGameOver();
            const finalScore = Math.floor(scoreRef.current);
            if (finalScore > highScore) setHighScore(finalScore);
            setHud({ score: finalScore, speed: speeds[laneRef.current], lives: 0 });
            return;
          }
        }
      }

      // Pickup collision
      if (pickupsRef.current.length) {
        const collected = [];
        for (const p of pickupsRef.current) {
          if (p.lane !== laneRef.current) continue;
          const pTop = p.y;
          const pBottom = p.y + PICKUP_SIZE;
          if (pTop <= PLAYER_Y_BOTTOM && pBottom >= PLAYER_Y_TOP) {
            collected.push(p);
          }
        }
        if (collected.length) {
          pickupsRef.current = pickupsRef.current.filter(
            (p) => !collected.includes(p)
          );
          livesRef.current = Math.min(MAX_LIVES, livesRef.current + collected.length);
        }
      }

      // Score update
      scoreRef.current = updateScore(scoreRef.current, speeds[laneRef.current], dt);

      // Throttle HUD updates
      const now = performance.now();
      if (now - lastHudUpdateRef.current > 120) {
        lastHudUpdateRef.current = now;
        setHud({
          score: Math.floor(scoreRef.current),
          speed: speeds[laneRef.current],
          lives: Math.max(0, livesRef.current),
        });
      }

      draw();
    },
    isFocused && !paused && !gameOver && !ready,
    60,
  );

  // Resizing the canvas clears its pixels. Keep the preview and suspended
  // frames visible without scheduling a continuous animation while idle.
  useEffect(() => {
    draw();
    const canvas = canvasRef.current;
    if (!canvas || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(draw);
    observer.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
    return () => observer.disconnect();
  }, [canvasRef, draw, difficultyCfg.speedMul]);

  const handleExport = useCallback(() => {
    const data = JSON.stringify({ control, difficulty, curve, sensitivity });
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lane-runner-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [control, curve, difficulty, sensitivity]);

  const handleImport = useCallback(
    async (file) => {
      try {
        const parsed = parseLaneSettings(await file.text());
        if (parsed.sensitivity !== undefined) setSensitivity(parsed.sensitivity);
        if (parsed.curve) setCurve(parsed.curve);
        if (parsed.control) setControl(parsed.control);
        if (parsed.difficulty) setDifficulty(parsed.difficulty);
        setSettingsMessage(parsed.control === 'tilt' && !tiltSupport.supported
          ? 'Imported settings. Tilt unavailable, keyboard and swipe enabled.'
          : 'Settings imported.');
      } catch {
        setSettingsMessage('Invalid settings file. Current settings are unchanged.');
      }
    },
    [setSensitivity, setCurve, setControl, setDifficulty, tiltSupport.supported]
  );

  const settings = (
    <div className="space-y-4 text-sm">
      <div className="space-y-1">
        <div className="font-semibold">Controls</div>
        <div className="flex items-center gap-2">
          <label htmlFor="lr-control" className="min-w-24 opacity-80">
            Mode
          </label>
          <select
            id="lr-control"
            value={control}
            onChange={(e) => {
              const next = e.target.value;
              setControl(next);
              if (next !== 'tilt') setTiltAllowed(false);
            }}
            className="rounded bg-black/40 border border-white/10 px-2 py-1"
          >
            <option value="keys">Keyboard + Swipe</option>
            <option value="touch">Touch Buttons</option>
            <option value="tilt" disabled={!tiltSupport.supported}>
              Tilt
            </option>
          </select>
        </div>
        <details className="rounded bg-slate-900/70 p-2" open={control === 'tilt'}>
          <summary className="cursor-pointer">Tilt preview</summary>
          <label className="mt-2 flex flex-wrap items-center gap-2">
            Sensitivity
            <input type="range" min="0.5" max="2" step="0.1" value={sensitivity}
              onChange={(e) => setSensitivity(parseFloat(e.target.value))} aria-label="Tilt sensitivity" />
            {sensitivity.toFixed(1)}
          </label>
          <label className="mt-2 flex flex-wrap items-center gap-2">
            Simulated tilt
            <input type="range" min="-30" max="30" value={previewAngle}
              onChange={(e) => setPreviewAngle(Number(e.target.value))} aria-label="Simulated tilt" />
            {previewAngle}°
          </label>
          <output className="mt-2 grid grid-cols-3 gap-1 text-center text-xs" aria-label="Lane preview">
            {['Left', 'Center', 'Right'].map((label, lane) => (
              <span key={label} aria-current={lane === previewLane ? 'true' : undefined}
                className={`rounded p-1 ${lane === previewLane ? 'bg-cyan-300 font-bold text-slate-950' : 'bg-slate-700'}`}>
                {lane === previewLane && '● '}{label}
              </span>
            ))}
          </output>
        </details>
        {control === 'tilt' && !tiltSupport.supported && (
          <div className="text-xs opacity-75">Tilt is not supported on this device.</div>
        )}

        {control === 'tilt' && tiltSupport.supported && (
          <div className="space-y-2 mt-2">
            {tiltSupport.needsPermission && !tiltAllowed && (
              <button
                onClick={requestTilt}
                className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
              >
                Enable tilt
              </button>
            )}
            {(!tiltSupport.needsPermission || tiltAllowed) && (
              <div className="flex items-center gap-2">
                <button
                  onClick={calibrateTilt}
                  className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                >
                  Calibrate
                </button>
              </div>
            )}
            {tiltSupport.needsPermission && tiltAllowed === false && (
              <div className="text-xs opacity-75">
                Some browsers require permission. Tap &quot;Enable tilt&quot; first.
              </div>
            )}
          </div>
        )}
      </div>

      {control === 'touch' && (
        <div className="space-y-1">
          <div className="font-semibold">Touch buttons</div>
          <div className="text-xs opacity-75">
            Use the on-screen buttons, or swipe left and right on the canvas.
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="font-semibold">Difficulty</div>
        <div className="flex items-center gap-2">
          <label htmlFor="lr-difficulty" className="min-w-24 opacity-80">
            Preset
          </label>
          <select
            id="lr-difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded bg-black/40 border border-white/10 px-2 py-1"
          >
            <option value="easy">Easy</option>
            <option value="normal">Normal</option>
            <option value="hard">Hard</option>
          </select>
        </div>
        <div className="text-xs opacity-75">
          Extra life pickups appear periodically and cap at {MAX_LIVES} lives.
        </div>
      </div>

      <div className="space-y-2">
        <div className="font-semibold">Ramp curve</div>
        <div className="flex items-center gap-2">
          <label htmlFor="lr-curve" className="min-w-24 opacity-80">
            Curve
          </label>
          <select
            id="lr-curve"
            value={curve}
            onChange={(e) => setCurve(e.target.value)}
            className="rounded bg-black/40 border border-white/10 px-2 py-1"
          >
            {Object.keys(CURVE_PRESETS).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs opacity-75">
          This controls how quickly speed and spawn rate ramp during the first minute.
        </div>
      </div>

      <div className="space-y-2">
        <div className="font-semibold">Export / import settings</div>
        {settingsMessage && <div role="status">{settingsMessage}</div>}
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
          >
            Export
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
          >
            Import
          </button>
          <input
            type="file"
            accept="application/json"
            ref={fileRef}
            className="hidden"
            aria-label="Import lane runner save"
            onChange={(e) => {
              const file = e.target.files && e.target.files[0];
              if (file) handleImport(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );

  const stageText = useMemo(() => {
    const s = Math.round(hud.speed);
    return `Speed ${s}`;
  }, [hud.speed]);

  return (
    <GameLayout
      gameId="lane-runner"
      isFocused={isFocused}
      onPauseChange={setPaused}
      pauseHotkeys={[mapping.pause]}
      restartHotkeys={[mapping.restart]}
      score={hud.score}
      highScore={highScore}
      lives={hud.lives}
      stage={ready ? undefined : stageText}
      onRestart={resetGame}
      settingsPanel={settings}
    >
      <div className={`${arcadeCss.surface} relative flex h-full min-h-0 w-full flex-col items-center bg-gradient-to-b from-slate-950 to-indigo-950`}>
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
          <canvas
            ref={canvasRef}
            className="h-full w-full touch-none"
            aria-label="Lane Runner game canvas"
            aria-describedby={ready ? 'lane-runner-start' : undefined}
          />
          {ready && (
            <div className={styles.intro}>
              <strong className="text-base text-white">Dodge the barriers</strong>
              <p id="lane-runner-start" className="text-sm text-cyan-100">
                Tap a lane, swipe or use {shortGameKey(mapping.left)} {shortGameKey(mapping.right)} to start
              </p>
              <button
                type="button"
                className="pointer-events-auto mt-1 min-h-11 rounded-lg bg-cyan-300 px-8 font-bold text-slate-950 hover:bg-cyan-200 focus-visible:ring-2 focus-visible:ring-white"
                aria-describedby="lane-runner-start"
                onClick={() => steer(laneRef.current)}
              >
                Play
              </button>
            </div>
          )}
        </div>
        {gameOver && (
          <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-slate-950/80 text-center">
            <strong className="text-xl">Game over</strong>
            <span className="text-sm text-cyan-200">Score {hud.score} · Best {highScore}</span>
            <button type="button" onClick={() => resetGame(true)} className="rounded-lg bg-cyan-300 px-5 py-2 font-bold text-slate-950 hover:bg-cyan-200">Play again</button>
          </div>
        )}
        {control === 'touch' && (
          <div className={`${arcadeCss.sidePad} shrink-0 py-1`}>
            <VirtualPad
              horizontalOnly
              onDirection={({ x }) => steer(laneRef.current + x)}
            />
          </div>
        )}
      </div>
    </GameLayout>
  );
};

export default LaneRunner;
