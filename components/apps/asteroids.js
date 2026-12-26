import arcadeCss from './compactArcade.module.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GameLoop from './Games/common/loop/GameLoop';
import InputRemap from './Games/common/input-remap/InputRemap';
import useSpriteFrames from './Games/common/useSpriteFrames';
import useInputMapping, { getMapping } from './Games/common/input-remap/useInputMapping';
import { shouldHandleGameKey, consumeGameKey, shortGameKey } from '../../utils/gameInput';
import GameLayout from './GameLayout';
import { createGame, resize as resizeGame, tick } from './asteroids-engine';
import { POWER_UPS } from './asteroids-utils';
import useGameControls, { useGameSettings } from './useGameControls';
import usePersistedState from '../../hooks/usePersistedState';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import useOPFS from '../../hooks/useOPFSJson';

const DEFAULT_MAP = {
  thrust: 'ArrowUp',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  fire: ' ',
  hyperspace: 'h',
};

const STAR_DENSITY = 8000;
const MAX_PARTICLES = 180;
const SHAKE_DECAY = 0.85;

const DIFFICULTIES = [
  { level: 1, name: 'Novice' },
  { level: 2, name: 'Pilot' },
  { level: 3, name: 'Warrior' },
  { level: 4, name: 'Commander' },
  { level: 5, name: 'Ace' },
];

const CONTROL_ACTIONS = {
  thrust: 'Thrust',
  left: 'Turn left',
  right: 'Turn right',
  fire: 'Fire',
  hyperspace: 'Hyperspace',
};

const drawCircle = (ctx, x, y, r, color, fill = false) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.stroke();
  }
};

// Never interpolate across the center of the screen when an object wraps.
const interpolate = (prev, next, alpha, span = Infinity) =>
  Math.abs(next - prev) > span / 2 ? next : prev * (1 - alpha) + next * alpha;

const ROCK_FACETS = ['#455272', '#374466', '#516484', '#7a8ca8', '#a7b5ce', '#8ea0be', '#758aa7', '#5c7195', '#4b5979'];

const renderAsteroid = (ctx, rock, alpha, width, height) => {
  const x = interpolate(rock.px, rock.x, alpha, width);
  const y = interpolate(rock.py, rock.y, alpha, height);
  const { shape, r } = rock;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rock.angle || 0);
  ctx.fillStyle = '#596b8e';
  ctx.strokeStyle = '#b3c1df';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (shape?.length) {
    ctx.moveTo(shape[0].x, shape[0].y);
    for (let i = 1; i < shape.length; i += 1) ctx.lineTo(shape[i].x, shape[i].y);
  } else {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Reuse the seeded silhouette as a low-poly mesh. The highlights rotate
  // with the rock, so no extra random samples are taken during drawing.
  if (shape?.length) {
    for (let i = 0; i < shape.length; i += 1) {
      const a = shape[i];
      const b = shape[(i + 1) % shape.length];
      ctx.fillStyle = ROCK_FACETS[i % ROCK_FACETS.length];
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, -r * 0.2);
      ctx.lineTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  drawCircle(ctx, -r * 0.18, -r * 0.12, r * 0.32, '#b7c7e9', true);
  drawCircle(ctx, -r * 0.19, -r * 0.18, r * 0.32, '#35425e', true);
  drawCircle(ctx, -r * 0.15, -r * 0.14, r * 0.24, '#465574', true);
  drawCircle(ctx, r * 0.36, r * 0.26, r * 0.13, '#283750', true);
  ctx.restore();
};

const renderParticles = (ctx, particles, alpha) => {
  particles.forEach((p) => {
    const x = interpolate(p.px, p.x, alpha);
    const y = interpolate(p.py, p.y, alpha);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    drawCircle(ctx, x, y, p.r, p.color, true);
  });
  ctx.globalAlpha = 1;
};

const INTERCEPTOR = ['interceptor'];
const renderGame = (ctx, game, alpha, worldW, worldH, { stars, particles, reducedMotion, shipImage }) => {
  if (!game) return;
  ctx.clearRect(0, 0, worldW, worldH);
  if (stars?.length) {
    stars.forEach((star) => {
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = '#9fb3ff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    });
    ctx.globalAlpha = 1;
  }
  if (game.lives <= 0) {
    if (particles?.length) renderParticles(ctx, particles, alpha);
    return;
  }
  const ship = game.ship;
  const sx = interpolate(ship.px, ship.x, alpha, worldW);
  const sy = interpolate(ship.py, ship.y, alpha, worldH);
  const angle = ship.angle;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);
  if (ship.hitCooldown > 0 && !reducedMotion) {
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(ship.hitCooldown * 0.2));
  }

  if (shipImage) {
    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(shipImage, -13, -16, 26, 29);
    ctx.restore();
  } else {
    // Twin fins, angled fuselage and a glass canopy.
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#a5f3fc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-11, -10);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -5);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-9, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#132449';
    ctx.beginPath();
    ctx.ellipse(1, 0, 5, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(-1, -1.5, 4, 1.5);
  }
  if (ship.thrusting) {
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-10, 3);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-10, -3);
    ctx.closePath();
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-15, -1, 7, 2);
  }

  // Shield bubble
  if (ship.shield > 0) {
    ctx.strokeStyle = 'cyan';
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, ship.r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  game.asteroids.forEach((a) => {
    renderAsteroid(ctx, a, alpha, worldW, worldH);
  });

  game.bullets.forEach((b) => {
    if (!b.active) return;
    const x = interpolate(b.px, b.x, alpha, worldW);
    const y = interpolate(b.py, b.y, alpha, worldH);
    drawCircle(ctx, x, y, b.r + 2.4, '#f59e0b6b', true);
    drawCircle(ctx, x, y, b.r, '#fef9c3', true);
  });

  if (game.ufo.active) {
    const x = interpolate(game.ufo.px, game.ufo.x, alpha);
    const y = interpolate(game.ufo.py, game.ufo.y, alpha);
    // UFO body
    ctx.fillStyle = '#7c3aed';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, game.ufo.r, game.ufo.r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Dome
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.ellipse(x, y - 3, game.ufo.r * 0.5, game.ufo.r * 0.3, 0, Math.PI, 0);
    ctx.fill();
  }

  game.ufoBullets.forEach((b) => {
    const x = interpolate(b.px, b.x, alpha);
    const y = interpolate(b.py, b.y, alpha);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(x, y, b.r, 0, Math.PI * 2);
    ctx.fill();
  });


  game.powerUps.forEach((p) => {
    const x = interpolate(p.px ?? p.x, p.x, alpha);
    const y = interpolate(p.py ?? p.y, p.y, alpha);
    const color =
      p.type === POWER_UPS.SHIELD
        ? 'cyan'
        : p.type === POWER_UPS.RAPID_FIRE
          ? 'yellow'
          : p.type === POWER_UPS.SPREAD
            ? 'orange'
            : 'lime';
    drawCircle(ctx, x, y, p.r, color); // Stroke
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'white';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let label = '?';
    if (p.type === POWER_UPS.SHIELD) label = 'S';
    if (p.type === POWER_UPS.RAPID_FIRE) label = 'R';
    if (p.type === POWER_UPS.SPREAD) label = 'V';
    if (p.type === POWER_UPS.EXTRA_LIFE) label = '+';
    ctx.fillText(label, x, y + 1);
    ctx.restore();
  });

  // Radar
  const radarSize = Math.min(68, worldW * 0.16, worldH * 0.2);
  const radarX = worldW - radarSize - 10;
  const radarY = 10;
  ctx.save();
  ctx.strokeStyle = '#67e8f969';
  ctx.strokeRect(radarX, radarY, radarSize, radarSize);
  const scaleX = radarSize / worldW;
  const scaleY = radarSize / worldH;
  ctx.fillStyle = '#fff';
  ctx.fillRect(radarX + sx * scaleX - 1, radarY + sy * scaleY - 1, 3, 3);
  ctx.fillStyle = '#67e8f9';
  game.asteroids.forEach((a) => {
    ctx.fillRect(radarX + a.x * scaleX - 1, radarY + a.y * scaleY - 1, 2, 2);
  });
  if (game.ufo.active) {
    ctx.fillStyle = '#f00';
    ctx.fillRect(radarX + game.ufo.x * scaleX - 1, radarY + game.ufo.y * scaleY - 1, 3, 3);
  }
  ctx.restore();

  if (game.waveBannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, game.waveBannerTimer / 30);
    ctx.fillStyle = 'white';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.waveBannerText, worldW / 2, 28);
    ctx.restore();
  }

  if (particles?.length) {
    renderParticles(ctx, particles, alpha);
  }

  // Render floating texts
  if (game?.floatingTexts?.length) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px sans-serif';
    game.floatingTexts.forEach((ft) => {
      ctx.globalAlpha = Math.max(0, ft.life / 60);
      ctx.fillStyle = ft.color || '#fff';
      const x = interpolate(ft.x, ft.x, alpha); // No interpolation needed really as they move slowly
      const y = interpolate(ft.y, ft.y, alpha);
      ctx.fillText(ft.text, x, y);
    });
    ctx.restore();
  }
};

const effects = {
  [POWER_UPS.SHIELD]: ['Shield', 'Absorb one hit'],
  [POWER_UPS.RAPID_FIRE]: ['Rapid', 'Fire faster'],
  [POWER_UPS.SPREAD]: ['Spread', 'Fire a fan of shots'],
  [POWER_UPS.EXTRA_LIFE]: ['Life', 'Gain one life'],
};

export function Inventory({ items, onUse }) {
  if (!items.length) return null;
  return (
    <div className="pointer-events-auto flex flex-wrap gap-1" role="group" aria-label="Inventory">
      {items.map((type, index) => {
        const [name, description] = effects[type] || ['Power-up', ''];
        return (
          <button key={index} type="button" onClick={() => onUse(index)}
            className="rounded bg-slate-800 px-2 py-1 text-sm text-cyan-100 hover:bg-slate-700 focus-visible:ring"
            aria-label={`Use ${name} power-up in slot ${index + 1}`} title={description}>
            {index + 1}: {name}
            <span className="block text-xs text-slate-200">{description}</span>
          </button>
        );
      })}
    </div>
  );
}

const Asteroids = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const canvasRef = useRef(null);
  const isTouch = useIsTouchDevice();
  const reducedMotion = usePrefersReducedMotion();
  const reducedMotionRef = useRef(reducedMotion);
  const fireHeldRef = useRef(false);
  const fireTapRef = useRef(false);
  const warpRef = useRef(false);
  const [mapping, setKey] = useInputMapping('asteroids', DEFAULT_MAP);
  const { muted, toggleMute, screenShake, setScreenShake } = useGameSettings('asteroids');
  const [particlesEnabled, setParticlesEnabled] = usePersistedState('game:asteroids:particles', true);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [restartKey, setRestartKey] = useState(0);
  const [liveText, setLiveText] = useState('');
  const [selectingLevel, setSelectingLevel] = useState(true);
  const [gameOver, setGameOver] = useState(false);
  const controlsRef = useRef(useGameControls(canvasRef, 'asteroids', {
    isFocused, enabled: !paused && !selectingLevel && !gameOver,
  }));
  useEffect(() => {
    if (!isFocused || paused || gameOver || selectingLevel) {
      fireHeldRef.current = false;
      fireTapRef.current = false;
      warpRef.current = false;
      return undefined;
    }
    const handleAction = (event) => {
      if (!shouldHandleGameKey(event, { isFocused }) || event.repeat) return;
      // A quick tap can begin and end between two physics ticks.
      if (event.key === mapping.fire) {
        consumeGameKey(event);
        fireTapRef.current = true;
      } else if (event.key === mapping.hyperspace) {
        consumeGameKey(event);
        warpRef.current = true;
      } else if ([mapping.left, mapping.right, mapping.thrust].includes(event.key)) {
        consumeGameKey(event);
      } else if (/^[1-9]$/.test(event.key)) {
        consumeGameKey(event);
        inventoryUseRef.current = Number(event.key) - 1;
      }
    };
    window.addEventListener('keydown', handleAction);
    return () => window.removeEventListener('keydown', handleAction);
  }, [isFocused, paused, gameOver, selectingLevel, mapping]);
  const [startLevelNum, setStartLevelNum] = useState(1);
  const loopRef = useRef(null);
  const gameRef = useRef(null);
  const { frames: shipFrames } = useSpriteFrames(INTERCEPTOR);
  const worldRef = useRef({ w: 0, h: 0 });
  const [inventory, setInventory] = useState([]);
  const [highScores, setHighScores] = useState({});
  const [lastScore, setLastScore] = useState(0);
  const [stage, setStage] = useState(startLevelNum);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [multiplier, setMultiplier] = useState(1);
  const [multiplierTimer, setMultiplierTimer] = useState(0);
  const highScoresRef = useRef({});
  const stageRef = useRef(stage);
  const scoreRef = useRef(score);
  const livesRef = useRef(lives);
  const multiplierRef = useRef(multiplier);
  const multiplierTimerRef = useRef(multiplierTimer);
  const [saveData, setSaveData, saveReady] = useOPFS('asteroids-save.json', { upgrades: [], ghost: [] });
  const saveDataRef = useRef(saveData);
  const inventoryUseRef = useRef(null);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const particlesRef = useRef([]);
  const starsRef = useRef([]);
  const shakeRef = useRef(0);
  const audioRef = useRef(null);
  const thrustCooldownRef = useRef(0);
  const particlesEnabledRef = useRef(particlesEnabled);
  const screenShakeRef = useRef(screenShake);
  const playToneRef = useRef(null);

  const playTone = useCallback((freq, duration = 0.08, volume = 0.12) => {
    if (muted || !audioRef.current || pausedRef.current) return;
    try {
      const ctx = audioRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = volume * 0.5;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch {
      /* ignore audio errors */
    }
  }, [muted]);

  useEffect(() => {
    const initAudio = () => {
      if (audioRef.current) return;
      try {
        audioRef.current = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        /* ignore audio init errors */
      }
    };
    window.addEventListener('pointerdown', initAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', initAudio);
      audioRef.current?.close?.();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
    if (!particlesEnabled || reducedMotion) particlesRef.current = [];
    particlesEnabledRef.current = particlesEnabled && !reducedMotion;
  }, [particlesEnabled, reducedMotion]);

  useEffect(() => {
    if (!screenShake || reducedMotion) shakeRef.current = 0;
    screenShakeRef.current = screenShake && !reducedMotion;
  }, [screenShake, reducedMotion]);

  useEffect(() => {
    playToneRef.current = playTone;
  }, [playTone]);

  useEffect(() => {
    const scores = {};
    try {
      const readScore = (key) => {
        const value = Number(localStorage.getItem(key));
        return Number.isFinite(value) && value >= 0 ? value : 0;
      };
      DIFFICULTIES.forEach((d) => {
        scores[d.level] = readScore(`asteroids-highscore-${d.level}`);
      });
      setLastScore(readScore('asteroids-lastscore'));
      const legacy = readScore('asteroids-highscore');
      if (legacy && !localStorage.getItem('asteroids-highscore-1')) {
        scores[1] = legacy;
        localStorage.setItem('asteroids-highscore-1', String(legacy));
      }
    } catch {
      // Private windows may block storage. Keep playing with session scores.
    }
    setHighScores(scores);
    highScoresRef.current = scores;
  }, []);
  useEffect(() => {
    highScoresRef.current = highScores;
  }, [highScores]);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    livesRef.current = lives;
  }, [lives]);
  useEffect(() => {
    multiplierRef.current = multiplier;
  }, [multiplier]);
  useEffect(() => {
    multiplierTimerRef.current = multiplierTimer;
  }, [multiplierTimer]);
  useEffect(() => {
    saveDataRef.current = saveData;
  }, [saveData]);

  useEffect(() => {
    if (!saveReady || selectingLevel) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const resize = () => {
      const worldW = canvas.clientWidth;
      const worldH = canvas.clientHeight;
      if (worldW <= 0 || worldH <= 0) return;
      worldRef.current = { w: worldW, h: worldH };
      canvas.width = Math.floor(worldW * dpr);
      canvas.height = Math.floor(worldH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const starCount = Math.max(30, Math.floor((worldW * worldH) / STAR_DENSITY));
      starsRef.current = Array.from({ length: starCount }, () => ({
        x: Math.random() * worldW,
        y: Math.random() * worldH,
        size: Math.random() > 0.8 ? 2 : 1,
        alpha: 0.3 + Math.random() * 0.7,
      }));
      if (gameRef.current) resizeGame(gameRef.current, worldW, worldH);
    };

    resize();
    window.addEventListener('resize', resize);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);

    const game = createGame({
      worldW: worldRef.current.w,
      worldH: worldRef.current.h,
      startLevel: startLevelNum,
      saveData: saveDataRef.current,
    });
    particlesRef.current = [];
    inventoryUseRef.current = null;
    gameRef.current = game;
    setInventory([]);
    setStage(game.level);
    setScore(game.score);
    setLives(game.lives);
    setMultiplier(game.multiplier);
    setMultiplierTimer(game.multiplierTimer);
    setGameOver(false);

    const spawnParticles = (x, y, color, count, speed = 1) => {
      if (!particlesEnabledRef.current) return;
      for (let i = 0; i < count; i += 1) {
        if (particlesRef.current.length >= MAX_PARTICLES) break;
        const angle = Math.random() * Math.PI * 2;
        const velocity = (0.5 + Math.random() * 0.8) * speed;
        particlesRef.current.push({
          x,
          y,
          px: x,
          py: y,
          dx: Math.cos(angle) * velocity,
          dy: Math.sin(angle) * velocity,
          life: 30 + Math.floor(Math.random() * 20),
          maxLife: 50,
          r: 1.5 + Math.random() * 1.5,
          color,
        });
      }
    };

    const processEvents = () => {
      game.events.forEach((evt) => {
        if (evt.type === 'inventory') setInventory(evt.inventory);
        if (evt.type === 'banner') setLiveText(evt.text);
        if (evt.type === 'level') {
          if (stageRef.current !== evt.level) setStage(evt.level);
          setLiveText(`Wave ${evt.level}`);
        }
        if (evt.type === 'lives') {
          if (livesRef.current !== evt.lives) setLives(evt.lives);
          setLiveText(`Lives ${Math.max(0, evt.lives)}`);
        }
        if (evt.type === 'hud') {
          if (scoreRef.current !== evt.score) setScore(evt.score);
          if (livesRef.current !== evt.lives) setLives(evt.lives);
          if (multiplierRef.current !== evt.multiplier) setMultiplier(evt.multiplier);
          if (multiplierTimerRef.current !== evt.multiplierTimer)
            setMultiplierTimer(evt.multiplierTimer);
        }
        if (evt.type === 'asteroidDestroyed') {
          spawnParticles(evt.x, evt.y, '#f8fafc', 12, 1.6);
          if (screenShakeRef.current) shakeRef.current = Math.max(shakeRef.current, 3);
          if (playToneRef.current) playToneRef.current(220, 0.06, 0.09);
        }
        if (evt.type === 'shipHit') {
          spawnParticles(evt.x, evt.y, '#38bdf8', 18, 2.2);
          if (screenShakeRef.current) shakeRef.current = Math.max(shakeRef.current, 6);
          if (playToneRef.current) playToneRef.current(110, 0.12, 0.12);
        }
        if (evt.type === 'ufoDestroyed') {
          spawnParticles(evt.x, evt.y, '#c084fc', 16, 1.8);
          if (screenShakeRef.current) shakeRef.current = Math.max(shakeRef.current, 4);
          if (playToneRef.current) playToneRef.current(160, 0.1, 0.1);
        }
        if (evt.type === 'gameOver') {
          loopRef.current?.stop();
          setLiveText(`Game over. Score ${evt.score}`);
          setGameOver(true);

          const difficulty = evt.startLevel || 1;
          const currentHigh = highScoresRef.current[difficulty] || 0;
          const newHigh = Math.max(evt.score, currentHigh);

          setHighScores((prev) => ({ ...prev, [difficulty]: newHigh }));
          setLastScore(evt.score);

          try {
            localStorage.setItem(`asteroids-highscore-${difficulty}`, String(newHigh));
            localStorage.setItem('asteroids-lastscore', String(evt.score));
          } catch { }

          const updated = { upgrades: saveDataRef.current.upgrades, ghost: evt.ghostData };
          saveDataRef.current = updated;
          setSaveData(updated);
          // Don't auto-select level, let Game Over screen show
        }
      });
    };

    const updateParticles = (dtScale) => {
      const next = [];
      particlesRef.current.forEach((p) => {
        const particle = p;
        particle.px = particle.x;
        particle.py = particle.y;
        particle.x += particle.dx * dtScale;
        particle.y += particle.dy * dtScale;
        particle.life -= 1 * dtScale;
        if (particle.life > 0) next.push(particle);
      });
      particlesRef.current = next;
    };

    const render = (alpha) => {
      const shake = screenShakeRef.current ? shakeRef.current : 0;
      ctx.save();
      if (shake > 0.1) {
        ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
      }
      renderGame(ctx, gameRef.current, alpha, worldRef.current.w, worldRef.current.h, {
        stars: starsRef.current,
        shipImage: shipFrames.current[0],
        particles: particlesRef.current,
        reducedMotion: reducedMotionRef.current,
      });
      ctx.restore();
    };

    const loop = new GameLoop(
      (dt) => {
        if (pausedRef.current) return;
        const { keys, joystick, fire, hyperspace } = controlsRef.current;
        const map = getMapping('asteroids', DEFAULT_MAP);
        const turn =
          (keys[map.left] ? -1 : 0) + (keys[map.right] ? 1 : 0) + (joystick.active ? joystick.x : 0);
        const thrust =
          (keys[map.thrust] ? 1 : 0) + (joystick.active ? -joystick.y : 0);
        const input = {
          turn,
          thrust,
          fire: fire || fireHeldRef.current || fireTapRef.current,
          hyperspace: hyperspace || warpRef.current,
          useInventory: inventoryUseRef.current,
        };
        fireTapRef.current = false;
        warpRef.current = false;
        controlsRef.current.hyperspace = false;
        inventoryUseRef.current = null;
        tick(gameRef.current, input, dt);
        processEvents();
        if (gameRef.current?.ship?.thrusting && particlesEnabledRef.current) {
          if (thrustCooldownRef.current <= 0) {
            const ship = gameRef.current.ship;
            const x = ship.x - Math.cos(ship.angle) * 12;
            const y = ship.y - Math.sin(ship.angle) * 12;
            spawnParticles(x, y, '#fbbf24', 3, 0.8);
            thrustCooldownRef.current = 2;
          } else {
            thrustCooldownRef.current -= dt / 16;
          }
        }
        updateParticles(dt / 16);
        if (!reducedMotionRef.current && starsRef.current.length) {
          const velX = gameRef.current.ship.velX || 0;
          const velY = gameRef.current.ship.velY || 0;
          starsRef.current.forEach((star) => {
            star.x += velX * 0.05;
            star.y += velY * 0.05;
            if (star.x < 0) star.x += worldRef.current.w;
            if (star.x > worldRef.current.w) star.x -= worldRef.current.w;
            if (star.y < 0) star.y += worldRef.current.h;
            if (star.y > worldRef.current.h) star.y -= worldRef.current.h;
          });
        }
        if (screenShakeRef.current) {
          shakeRef.current = Math.max(0, shakeRef.current * Math.pow(SHAKE_DECAY, dt / 16));
        }
      },
      undefined,
      { fps: 60, maxDt: 32, render, interpolation: true },
    );

    loopRef.current = loop;
    if (!pausedRef.current) loop.start();

    return () => {
      loop.stop();
      window.removeEventListener('resize', resize);
      observer?.disconnect();
      loopRef.current = null;
    };
  }, [
    dpr,
    shipFrames,
    restartKey,
    saveReady,
    selectingLevel,
    startLevelNum,
    setSaveData,
  ]);

  const restartGame = () => {
    pausedRef.current = false;
    setPaused(false);
    setSelectingLevel(true);
    setGameOver(false);
    setRestartKey((k) => k + 1);
  };

  const resetProgress = () => {
    if (!window.confirm('Clear saved upgrades and the last flight? High scores will stay.')) return;
    const cleared = { upgrades: [], ghost: [] };
    saveDataRef.current = cleared;
    setSaveData(cleared);
    restartGame();
  };

  const multiplierRatio = Math.min(1, multiplierTimer / 180);

  const settingsPanel = useMemo(
    () => (
      <div className="space-y-3 text-sm text-slate-100">
        <div className="flex items-center justify-between">
          <span>Particles</span>
          <button
            type="button"
            aria-pressed={particlesEnabled}
            onClick={() => setParticlesEnabled((v) => !v)}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 focus:outline-none focus:ring"
          >
            {particlesEnabled ? 'On' : 'Off'}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span>Screen shake</span>
          <button
            type="button"
            aria-pressed={screenShake}
            onClick={() => setScreenShake((v) => !v)}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 focus:outline-none focus:ring"
          >
            {screenShake ? 'On' : 'Off'}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <span>Sound FX</span>
          <button
            type="button"
            aria-pressed={!muted}
            onClick={toggleMute}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 focus:outline-none focus:ring"
          >
            {muted ? 'Muted' : 'On'}
          </button>
        </div>
        <div className="pt-2 border-t border-slate-700/70">
          <div className="mb-2 text-xs font-semibold tracking-wide text-slate-300 uppercase">Controls</div>
          <InputRemap mapping={mapping} setKey={setKey} actions={CONTROL_ACTIONS} />
        </div>
      </div>
    ),
    [mapping, muted, particlesEnabled, screenShake, setKey, setParticlesEnabled, setScreenShake, toggleMute],
  );

  return (
    <GameLayout
      gameId="asteroids"
      stage={stage}
      lives={Math.max(0, lives)}
      score={score}
      highScore={highScores[startLevelNum]}
      settingsPanel={settingsPanel}
      isFocused={isFocused}
      onPauseChange={(p) => {
        pausedRef.current = p;
        setPaused(p);
        const loop = loopRef.current;
        if (!loop) return;
        if (p || gameOver) loop.stop();
        else loop.start();
      }}
      onRestart={restartGame}
    >
      {selectingLevel && (
        <div className={`${arcadeCss.surface} absolute inset-0 z-40 flex flex-col overflow-auto bg-slate-950/30 px-3 py-1 text-white`}>
          <div className={`${arcadeCss.difficultyList} m-auto flex w-full max-w-xs flex-col gap-2`}>
            <div className="flex items-center justify-center gap-3">
              <svg width="38" height="38" viewBox="-18 -18 36 36" aria-hidden="true">
                <g transform="rotate(-30)">
                  <path d="M10 0L-11 -11L-8 0L-11 11Z" fill="#0ea5e9" stroke="#a5f3fc" />
                  <path d="M16 0L-9 -5L-6 0L-9 5Z" fill="#f0f9ff" />
                  <ellipse cx="1" rx="5" ry="2" fill="#132449" />
                  <path d="M-8 -3L-17 0L-8 3Z" fill="#fbbf24" />
                </g>
              </svg>
              <h2 className="text-2xl font-bold tracking-wide">Asteroids</h2>
            </div>
            <p className="text-center text-xs text-cyan-100">
              {isTouch ? 'Drag left to steer and thrust · Hold Fire to shoot' :
                `${shortGameKey(mapping.left)} ${shortGameKey(mapping.right)} Turn · ${shortGameKey(mapping.thrust)} Thrust · Hold ${shortGameKey(mapping.fire)} to fire · ${shortGameKey(mapping.hyperspace)} Warp`}
            </p>
            <div className={`${arcadeCss.difficultyCaption} flex justify-between text-xs uppercase tracking-wider text-slate-300`}>
              <span>Difficulty</span><span>Best</span>
            </div>
            {DIFFICULTIES.map((d) => (
              <div key={d.level} className={`${arcadeCss.difficultyChoice} flex items-center justify-between gap-3`}>
                <button
                  type="button"
                  onClick={() => {
                    setStartLevelNum(d.level);
                    setSelectingLevel(false);
                    setGameOver(false);
                    setRestartKey((k) => k + 1);
                  }}
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-left font-medium transition-colors focus-visible:ring ${d.level === 1
                    ? 'border-cyan-200 bg-cyan-300 text-slate-950 hover:bg-cyan-200'
                    : 'border-slate-600 bg-slate-800/90 hover:bg-slate-700'}`}
                >
                  {d.name}
                </button>
                <span className="w-12 text-right text-sm tabular-nums text-cyan-200">
                  {highScores[d.level] || 0}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>{lastScore > 0 && `Last score: ${lastScore}`}</span>
              <button type="button" onClick={resetProgress} className="rounded px-2 py-1 hover:bg-slate-700">
                Reset Progress
              </button>
            </div>
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        style={{
          background: 'radial-gradient(ellipse at 0 5%, #103458 0%, transparent 58%), radial-gradient(ellipse at 95% 90%, #29204c, transparent 58%), #060d22',
        }}
        aria-label="Asteroids game canvas"
      />
      {!selectingLevel && !gameOver && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-20 flex max-w-[62%] flex-col gap-2">
          {multiplier > 1 && (
            <div className="w-28 rounded border border-slate-700/70 bg-slate-900/75 px-2 py-1 text-xs text-slate-200">
              <div className="flex items-center justify-between">
                <span>Multiplier</span>
                <span className="font-semibold text-emerald-300">×{multiplier}</span>
              </div>
              <div className="mt-1 h-1 rounded bg-slate-800">
                <div className="h-full rounded bg-emerald-400" style={{ width: `${multiplierRatio * 100}%` }} />
              </div>
            </div>
          )}
            <Inventory items={inventory} onUse={(index) => { inventoryUseRef.current = index; }} />
        </div>
      )}
      {isTouch && !selectingLevel && !gameOver && (
        <div className="absolute bottom-3 right-3 flex items-center gap-2 text-sm font-semibold">
          <button
            type="button"
            className="h-12 rounded-full border border-slate-400 bg-slate-900/85 px-3 text-white active:bg-violet-800"
            onClick={() => { warpRef.current = true; }}
          >
            Warp
          </button>
          <button
            type="button"
            className="h-16 w-16 touch-none select-none rounded-full border border-cyan-200 bg-cyan-300/90 text-slate-950 active:bg-cyan-100"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              fireTapRef.current = true;
              fireHeldRef.current = true;
            }}
            onPointerUp={() => { fireHeldRef.current = false; }}
            onPointerCancel={() => { fireHeldRef.current = false; }}
            onLostPointerCapture={() => { fireHeldRef.current = false; }}
            onClick={(event) => { if (event.detail === 0) fireTapRef.current = true; }}
          >
            Fire
          </button>
        </div>
      )}
      {gameOver && !selectingLevel && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70">
          <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-6 text-center text-white shadow-xl max-w-sm">
            <div className="text-xl font-semibold mb-2">Game Over</div>
            <div className="text-sm text-slate-300 mb-4">
              Score: <span className="font-semibold text-emerald-300">{Math.floor(lastScore)}</span> · High:{' '}
              <span className="font-semibold text-indigo-300">{highScores[startLevelNum] || 0}</span>
            </div>
            <div className="flex gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  setSelectingLevel(false);
                  setGameOver(false);
                  setRestartKey((k) => k + 1);
                }}
                className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 focus:outline-none focus:ring"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectingLevel(true);
                  setGameOver(false);
                }}
                className="px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 focus:outline-none focus:ring"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
      <div aria-live="polite" className="sr-only">
        {liveText}
      </div>
    </GameLayout>
  );
};

export default Asteroids;
