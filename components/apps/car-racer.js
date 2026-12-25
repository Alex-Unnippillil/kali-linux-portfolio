import React, { useRef, useEffect, useState } from 'react';
import useGameLoop from './Games/common/useGameLoop';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import { consumeGameKey, shouldHandleGameKey } from '../../utils/gameInput';
import { drawRace } from './car-racer.renderer';
import { CAR_SKINS } from '../../apps/games/car-racer/customization';
import { hasOffscreenCanvas } from '../../utils/feature';

// Canvas dimensions
const WIDTH = 300;
const HEIGHT = 400;

// Track and entity settings
const LANES = 3;
const CAR_HEIGHT = 50;
const OBSTACLE_HEIGHT = 40;
const SPEED = 200; // pixels per second
const SPAWN_TIME = 1; // seconds between obstacles
const BOOST_DURATION = 2; // boost length in seconds
const NEAR_INTERVAL = 0.3;
const FAR_INTERVAL = 0.5;
const BG_NEAR_INTERVAL = 0.5;
const BG_FAR_INTERVAL = 1;
const DRIFT_WINDOW = 1;
const DRIFT_SCORE = 50;

const MEDAL_THRESHOLDS = [
  { name: 'bronze', score: 500 },
  { name: 'silver', score: 1000 },
  { name: 'gold', score: 1500 },
];

export const getMedal = (score) => {
  let medal = null;
  for (const { name, score: s } of MEDAL_THRESHOLDS) {
    if (score >= s) medal = name;
  }
  return medal;
};

// Simple AABB collision used in game and tests
export const checkCollision = (car, obstacle) =>
  car.lane === obstacle.lane &&
  obstacle.y < car.y + car.height &&
  obstacle.y + obstacle.height > car.y;

const readStorage = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};

// Canvas ownership is exclusive. Create a fresh surface on each mount, including
// React Strict Mode remounts, and never get a 2D context before transferring it.
function attachRenderer(host) {
  const createCanvas = () => {
    const element = document.createElement('canvas');
    element.width = WIDTH;
    element.height = HEIGHT;
    element.className = 'h-full w-full object-contain';
    element.style.imageRendering = 'pixelated';
    element.setAttribute('aria-label', 'Three-lane race track');
    host.replaceChildren(element);
    return element;
  };
  let canvas = createCanvas();
  let worker;
  let context;
  let lastFrame;
  const renderLocally = () => {
    if (worker) {
      worker.onerror = null;
      worker.terminate();
      worker = null;
      canvas = createCanvas();
    }
    context = canvas.getContext('2d');
    if (lastFrame) drawRace(context, lastFrame);
  };
  if (typeof Worker === 'function' && hasOffscreenCanvas()) {
    try {
      worker = new Worker(new URL('./car-racer.worker.js', import.meta.url));
      worker.onerror = renderLocally;
      const offscreen = canvas.transferControlToOffscreen();
      worker.postMessage({ canvas: offscreen }, [offscreen]);
    } catch {
      renderLocally();
    }
  } else {
    renderLocally();
  }
  return {
    draw(frame) {
      lastFrame = frame;
      if (worker) worker.postMessage(frame);
      else drawRace(context, frame);
    },
    dispose() {
      if (worker) {
        worker.onerror = null;
        worker.terminate();
      }
      canvas.remove();
    },
  };
}

const buttonStyle = 'min-h-9 rounded-md border border-slate-600 bg-slate-800 px-2 text-sm enabled:hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-50';

const CarRacer = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const hostRef = useRef(null);
  const rendererRef = useRef(null);
  const [phase, setPhase] = useState('menu');
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [highScore, setHighScore] = useState(() =>
    Math.max(0, parseInt(readStorage('car_racer_high', '0'), 10) || 0),
  );
  const [skin, setSkin] = useState(() => readStorage('car_racer_skin', CAR_SKINS[0].key));
  const currentSkin = CAR_SKINS.find((s) => s.key === skin) || CAR_SKINS[0];
  const [sound, setSound] = useState(true);
  const [laneAssist, setLaneAssist] = useState(false);
  const [driftCombo, setDriftCombo] = useState(0);
  const [boost, setBoost] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const audioCtxRef = useRef(null);
  const obstaclesRef = useRef([]);
  const car = useRef({ lane: 1, y: HEIGHT - CAR_HEIGHT - 10, height: CAR_HEIGHT });
  const roadsideRef = useRef({ near: [], far: [] });
  const backgroundRef = useRef({ near: [], far: [] });
  const boostRef = useRef(0);
  const ghostDataRef = useRef([]);
  const ghostRunRef = useRef([]);
  const ghostLane = useRef(1);
  const ghostIndex = useRef(0);
  const elapsed = useRef(0);
  const drift = useRef({ time: 0, count: 0 });
  const timers = useRef({});
  const crashed = useRef(false);
  const running = phase === 'running' && isFocused;
  const speed = running ? SPEED * (boost ? 2 : 1) : 0;
  const save = (key, value) => {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      setStorageError(true);
    }
  };

  const playBeep = () => {
    if (!sound) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      const ctx = audioCtxRef.current ??= new Audio();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.value = 0.1;
      osc.frequency.value = 440;
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {
      setSound(false);
    }
  };

  useEffect(() => {
    const renderer = attachRenderer(hostRef.current);
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      audioCtxRef.current?.close?.();
      audioCtxRef.current = null;
    };
  }, []);

  useEffect(() => {
    const pause = () => setPhase((value) => value === 'running' ? 'paused' : value);
    const checkVisibility = () => { if (document.hidden) pause(); };
    if (!isFocused) pause();
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', checkVisibility);
    return () => {
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', checkVisibility);
    };
  }, [isFocused]);

  const finishRace = () => {
    const points = Math.floor(scoreRef.current);
    if (points > highScore) {
      setHighScore(points);
      save('car_racer_high', points);
    }
    if (ghostRunRef.current.length > 1 && points >= Number(readStorage('car_racer_ghost_score', 0))) {
      save('car_racer_ghost', JSON.stringify(ghostRunRef.current));
      save('car_racer_ghost_score', points);
    }
    const medal = getMedal(points);
    if (medal) {
      let medals;
      try {
        medals = JSON.parse(readStorage('car_racer_medals', '{}'));
      } catch {
        medals = {};
      }
      save('car_racer_medals', JSON.stringify({ ...medals, [points]: medal }));
    }
    setBoost(false);
    setDriftCombo(0);
  };

  const resetGame = () => {
    crashed.current = false;
    obstaclesRef.current = [];
    car.current.lane = 1;
    roadsideRef.current = { near: [], far: [] };
    backgroundRef.current = { near: [], far: [] };
    scoreRef.current = 0;
    elapsed.current = 0;
    timers.current = { spawn: 0, near: 0, far: 0, bgNear: 0, bgFar: 0, offset: 0 };
    boostRef.current = 0;
    drift.current = { time: 0, count: 0 };
    ghostRunRef.current = [{ t: 0, lane: 1 }];
    ghostIndex.current = 0;
    ghostLane.current = 1;
    try {
      const data = JSON.parse(readStorage('car_racer_ghost', '[]'));
      ghostDataRef.current = Array.isArray(data)
        ? data.filter((entry) => Number.isFinite(entry?.t) && [0, 1, 2].includes(entry.lane))
        : [];
    } catch {
      ghostDataRef.current = [];
    }
    setScore(0);
    setBoost(false);
    setDriftCombo(0);
    setPhase('running');
  };

  const steer = (dir) => {
    if (!running) return;
    const lane = car.current.lane + dir;
    if (lane < 0 || lane >= LANES) return;
    if (laneAssist && obstaclesRef.current.some((o) => checkCollision({ ...car.current, lane }, o))) return;
    car.current.lane = lane;
    playBeep();
    const now = elapsed.current;
    ghostRunRef.current.push({ t: now, lane });
    const count = now - drift.current.time < DRIFT_WINDOW ? drift.current.count + 1 : 1;
    drift.current = { time: now, count };
    setDriftCombo(count);
    scoreRef.current += DRIFT_SCORE * count;
    setScore(Math.floor(scoreRef.current));
  };

  const triggerBoost = () => {
    if (!running || boostRef.current > 0) return;
    boostRef.current = BOOST_DURATION;
    setBoost(true);
  };

  const togglePause = () => {
    if (running) setPhase('paused');
    else if (phase === 'paused' && isFocused) setPhase('running');
  };

  useEffect(() => {
    const handle = (event) => {
      if (!shouldHandleGameKey(event, { isFocused }) || event.repeat) return;
      if (phase !== 'running' && phase !== 'paused') return;
      const key = event.key.toLowerCase();
      if (key === ' ' || key === 'p') togglePause();
      else if (key === 'arrowleft' || key === 'a') steer(-1);
      else if (key === 'arrowright' || key === 'd') steer(1);
      else if (key === 'arrowup' || key === 'w') triggerBoost();
      else return;
      consumeGameKey(event);
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

  useGameLoop((dt) => {
    if (crashed.current) return;
    const state = timers.current;
    const boosted = Math.min(dt, boostRef.current);
    const distance = SPEED * (dt + boosted);
    elapsed.current += dt;
    state.offset = (state.offset + distance) % 80;
    state.spawn += dt;
    if (state.spawn >= SPAWN_TIME) {
      state.spawn -= SPAWN_TIME;
      obstaclesRef.current.push({
        lane: Math.floor(Math.random() * LANES),
        y: -OBSTACLE_HEIGHT,
        height: OBSTACLE_HEIGHT,
      });
    }
    for (const obstacle of obstaclesRef.current) obstacle.y += distance;
    obstaclesRef.current = obstaclesRef.current.filter((o) => o.y < HEIGHT);

    if (!reducedMotion) {
      const scroll = (objects, key, interval, rate, startY, stars = false) => {
        state[key] += dt;
        if (state[key] >= interval) {
          state[key] -= interval;
          objects.push({ x: stars ? Math.random() * WIDTH : 0, y: startY });
        }
        for (const object of objects) object.y += distance * rate;
        return objects.filter((object) => object.y < HEIGHT);
      };
      const roadside = roadsideRef.current;
      roadside.near = scroll(roadside.near, 'near', NEAR_INTERVAL, 1.2, -30);
      roadside.far = scroll(roadside.far, 'far', FAR_INTERVAL, 0.5, -20);
      const background = backgroundRef.current;
      background.near = scroll(background.near, 'bgNear', BG_NEAR_INTERVAL, 0.3, -10, true);
      background.far = scroll(background.far, 'bgFar', BG_FAR_INTERVAL, 0.15, -10, true);
    }
    const ghost = ghostDataRef.current;
    while (ghost[ghostIndex.current]?.t <= elapsed.current) {
      ghostLane.current = ghost[ghostIndex.current++].lane;
    }
    if (drift.current.count && elapsed.current - drift.current.time >= DRIFT_WINDOW) {
      drift.current.count = 0;
      setDriftCombo(0);
    }
    boostRef.current -= boosted;
    if (boosted && !boostRef.current) setBoost(false);
    if (obstaclesRef.current.some((o) => checkCollision(car.current, o))) {
      crashed.current = true;
      finishRace();
      playBeep();
      setPhase('crashed');
    } else {
      scoreRef.current += distance / 2;
      setScore(Math.floor(scoreRef.current));
    }
    rendererRef.current.draw({
      car: car.current,
      carColor: currentSkin.color,
      obstacles: obstaclesRef.current,
      roadside: reducedMotion ? null : {
        near: roadsideRef.current.near.map((r) => r.y),
        far: roadsideRef.current.far.map((r) => r.y),
      },
      background: reducedMotion ? null : backgroundRef.current,
      lineOffsetNear: state.offset % 40,
      lineOffsetFar: state.offset / 2,
      ghost: ghost.length ? { lane: ghostLane.current, y: car.current.y } : null,
    });
  }, running, 60);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-auto bg-slate-950 text-white select-none">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 p-2 text-sm tabular-nums">
        <span>Score: {score}</span>
        <span>High: {highScore}</span>
        {getMedal(score) && <span data-testid="medal-display">Medal: {getMedal(score)}</span>}
        {boost && <span className="text-cyan-300">Boost!</span>}
        {driftCombo > 1 && <span>Drift ×{driftCombo}</span>}
        <span>{speed} px/s</span>
      </div>
      <div className="h-1 shrink-0 bg-slate-700">
        <div className="h-full bg-green-500" style={{ width: speed / (SPEED * 2) * 100 + '%' }} />
      </div>
      <div className="relative min-h-36 flex-1 bg-black">
        <div ref={hostRef} className="absolute inset-0" />
        {phase === 'menu' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/80 text-center">
            <div className="flex gap-4">
              {CAR_SKINS.map((s) => (
                <button
                  key={s.key}
                  aria-label={s.label}
                  aria-pressed={currentSkin.key === s.key}
                  onClick={() => { setSkin(s.key); save('car_racer_skin', s.key); }}
                  className="rounded border-2 border-transparent p-1 aria-pressed:border-cyan-300"
                >
                  <span className="block h-10 w-7 rounded" style={{ backgroundColor: s.color }} />
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-300">← → steer · ↑ boost · P pause</p>
            <button className={buttonStyle} onClick={resetGame}>Start</button>
          </div>
        )}
        {phase === 'crashed' && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75">
            <div className="text-2xl">Crash!</div>
            <div>Final score {score}</div>
            <button className={buttonStyle} onClick={resetGame}>Restart</button>
          </div>
        )}
        {phase === 'paused' && <div className="absolute inset-0 grid place-items-center bg-black/60">Paused</div>}
      </div>
      {phase !== 'menu' && (
        <div className="flex shrink-0 flex-wrap justify-center gap-1 p-2">
          <button className={buttonStyle} aria-label="Steer left" onClick={() => steer(-1)} disabled={!running}>←</button>
          <button className={buttonStyle} aria-label="Steer right" onClick={() => steer(1)} disabled={!running}>→</button>
          <button className={buttonStyle} onClick={triggerBoost} disabled={!running || boost}>Boost</button>
          <button className={buttonStyle} onClick={togglePause} disabled={phase === 'crashed'}>
            {phase === 'paused' ? 'Resume' : 'Pause'}
          </button>
          <button className={buttonStyle} onClick={() => {
            if (phase !== 'crashed') finishRace();
            setPhase('menu');
          }}>Reset</button>
          <button className={buttonStyle} aria-pressed={sound} onClick={() => setSound(!sound)}>
            {sound ? 'Sound: on' : 'Sound: off'}
          </button>
          <button className={buttonStyle} aria-pressed={laneAssist} onClick={() => setLaneAssist(!laneAssist)}>
            {laneAssist ? 'Lane Assist: on' : 'Lane Assist: off'}
          </button>
        </div>
      )}
      {storageError && <p role="status">Storage unavailable. Scores last until you close this game.</p>}
    </div>
  );
};

export default CarRacer;
