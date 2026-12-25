import arcadeCss from './compactArcade.module.css';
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

// Paint locally during worker startup. A transferred canvas cannot be drawn
// here, so only put the worker's separate surface on screen after its first draw.
function attachRenderer(host) {
  const createCanvas = () => {
    const element = document.createElement('canvas');
    element.width = WIDTH * 2;
    element.height = HEIGHT * 2;
    element.className = 'h-full w-full object-contain';
    element.setAttribute('aria-label', 'Three-lane race track');
    return element;
  };
  let canvas = createCanvas();
  host.replaceChildren(canvas);
  let context = canvas.getContext('2d');
  let worker;
  let lastFrame;
  const stopWorker = () => {
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      worker = null;
    }
  };
  const renderLocally = () => {
    stopWorker();
    if (context) return;
    canvas = createCanvas();
    context = canvas.getContext('2d');
    if (lastFrame) drawRace(context, lastFrame);
    host.replaceChildren(canvas);
  };
  if (typeof Worker === 'function' && hasOffscreenCanvas()) {
    try {
      const surface = createCanvas();
      const offscreen = surface.transferControlToOffscreen();
      worker = new Worker(new URL('./car-racer.worker.js', import.meta.url));
      worker.onerror = renderLocally;
      worker.onmessage = ({ data }) => {
        if (data !== 'painted') return;
        worker.onmessage = null;
        worker.postMessage(lastFrame);
        canvas = surface;
        context = null;
        host.replaceChildren(canvas);
      };
      worker.postMessage({ canvas: offscreen }, [offscreen]);
    } catch {
      renderLocally();
    }
  }
  return {
    draw(frame) {
      // Don't queue animation frames behind a worker script still downloading.
      if (worker && (!context || !lastFrame)) worker.postMessage(frame);
      if (context) drawRace(context, frame);
      lastFrame = frame;
    },
    dispose() {
      stopWorker();
      canvas.remove();
    },
  };
}

const buttonStyle = 'min-h-10 min-w-10 rounded-md border border-slate-600 bg-slate-800 px-2 text-sm enabled:hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-50';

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

  useEffect(() => {
    if (phase !== 'menu') return;
    rendererRef.current.draw({
      car: { lane: 1, y: 317, height: CAR_HEIGHT },
      carColor: currentSkin.color,
      offset: 8,
      obstacles: [],
    });
  }, [currentSkin.color, phase]);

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
    scoreRef.current = 0;
    elapsed.current = 0;
    timers.current = { spawn: 0, offset: 0 };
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
      if (phase === 'menu' || phase === 'crashed') {
        if (event.key === 'Enter' || event.key === ' ') {
          consumeGameKey(event);
          resetGame();
        }
        return;
      }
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
      offset: reducedMotion ? 0 : state.offset,
      boost: boostRef.current > 0,
      ghost: ghost.length ? { ...car.current, lane: ghostLane.current } : null,
    });
  }, running, 60);

  return (
    <div className={`${arcadeCss.surface} relative flex h-full min-h-0 w-full flex-col overflow-auto bg-slate-950 text-white select-none`}>
      <div className={`${arcadeCss.raceScore} flex shrink-0 flex-wrap items-center justify-between gap-2 p-2 text-sm tabular-nums`}>
        <span>Score: {score}</span>
        <span>High: {highScore}</span>
        {getMedal(score) && <span data-testid="medal-display">Medal: {getMedal(score)}</span>}
        {boost && <span className="text-cyan-300">Boost!</span>}
        {driftCombo > 1 && <span>Drift ×{driftCombo}</span>}
        <span>{speed} px/s</span>
      </div>
      <div className={`${arcadeCss.speedBar} h-1 shrink-0 bg-slate-700`}>
        <div className="h-full bg-green-500" style={{ width: speed / (SPEED * 2) * 100 + '%' }} />
      </div>
      <div className={`${arcadeCss.road} relative min-h-60 flex-1 bg-gradient-to-r from-slate-950 via-slate-800 to-slate-950`}>
        <div ref={hostRef} className="absolute inset-0 touch-none"
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary || !running) return;
            const rect = event.currentTarget.getBoundingClientRect();
            steer(event.clientX < rect.left + rect.width / 2 ? -1 : 1);
          }}
        />
        {phase === 'menu' && (
          <div className={`${arcadeCss.paintMenu} absolute inset-x-0 top-0 flex h-3/4 flex-col items-center justify-center gap-2 bg-gradient-to-b from-slate-950/90 via-slate-950/80 to-transparent text-center`}>
            <h2 className="text-xl font-bold tracking-tight">Choose your ride</h2>
            <div className="flex gap-3" role="group" aria-label="Paint color">
              {CAR_SKINS.map((s) => (
                <button
                  key={s.key}
                  aria-label={s.label}
                  aria-pressed={currentSkin.key === s.key}
                  onClick={() => { setSkin(s.key); save('car_racer_skin', s.key); }}
                  className="rounded-xl border-2 border-transparent p-1 aria-pressed:border-cyan-300"
                >
                  <span className="block h-7 w-9 rounded-lg shadow-inner" style={{ backgroundColor: s.color }} />
                </button>
              ))}
            </div>
            <p className="rounded bg-slate-950/90 px-2 py-1 text-xs text-slate-100">
              Tap either side or use ← → to steer · ↑ boosts
            </p>
            <button className="rounded-lg bg-cyan-300 px-9 py-2 font-bold text-slate-950 hover:bg-cyan-200" onClick={resetGame}>Start</button>
          </div>
        )}
        {phase === 'crashed' && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75">
            <div className="text-2xl">Crash!</div>
            <div>Final score {score}</div>
            <button className="rounded-lg bg-cyan-300 px-7 py-2 font-bold text-slate-950 hover:bg-cyan-200" onClick={resetGame}>Restart</button>
          </div>
        )}
        {phase === 'paused' && <div className="absolute inset-0 grid place-items-center bg-black/60">Paused</div>}
      </div>
      {phase !== 'menu' && (
        <div className={`${arcadeCss.raceControls} flex shrink-0 flex-wrap justify-center gap-1 p-2`}>
          <button className={buttonStyle} aria-label="Steer left" onClick={() => steer(-1)} disabled={!running}>←</button>
          <button className={buttonStyle} aria-label="Steer right" onClick={() => steer(1)} disabled={!running}>→</button>
          <button className={buttonStyle + ' text-cyan-200'} onClick={triggerBoost} disabled={!running || boost}>Boost</button>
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
