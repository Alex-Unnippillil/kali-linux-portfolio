import React, { useCallback, useEffect, useRef, useState } from 'react';
import GameLayout from './GameLayout';
import InputRemap from './Games/common/input-remap/InputRemap';
import useInputMapping from './Games/common/input-remap/useInputMapping';
import useCanvasResize from '../../hooks/useCanvasResize';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import useIsTouchDevice from '../../hooks/useIsTouchDevice';
import styles from './flappy-bird.module.css';
import useGameAudio from '../../hooks/useGameAudio';
import {
  BIRD_SKINS,
  BIRD_ANIMATION_FRAMES,
  PIPE_SKINS,
} from '../../apps/games/flappy-bird/skins';
import {
  createFlappyEngine,
  GRAVITY_VARIANTS,
  GAME_WIDTH,
  GAME_HEIGHT,
} from '../../apps/games/flappy-bird/engine';
import { createFlappyRenderer } from '../../apps/games/flappy-bird/renderer';
import { loadBestRun, listGhostOptions, recordRun, ghostDeltas } from '../../games/flappy-bird/ghost';
import {
  STORAGE_KEYS,
  readBoolean,
  readNumber,
  writeValue,
  migrateLegacyFlappyRecords,
  readHighScore,
  writeHighScore,
} from '../../apps/games/flappy-bird/storage';
import { consumeGameKey, shouldHandleGameKey, shortGameKey } from '../../utils/gameInput';
import { pollTwinStick } from '../../utils/gamepad';

const SETTINGS_DEFAULTS = {
  gravityVariant: 1,
  practiceMode: false,
  showGhost: true,
  reducedMotion: false,
  highHz: false,
  showHitbox: false,
  sfxEnabled: true,
};

const buildScoreEntries = (scores) =>
  scores.map((score, index) => ({ id: `${score}-${index}`, score }));

const FlappyBird = ({ windowMeta } = {}) => {
  const isWindowFocused = windowMeta?.isFocused ?? true;
  const prefersReducedMotion = usePrefersReducedMotion();
  const isTouch = useIsTouchDevice();
  const canvasRef = useCanvasResize(GAME_WIDTH, GAME_HEIGHT);
  const liveRef = useRef(null);
  const engineRef = useRef(null);
  const rendererRef = useRef(null);
  const ctxRef = useRef(null);
  const frameAccumulatorRef = useRef(0);
  const focusPausedRef = useRef(false);
  const lastRunRef = useRef(null);
  const milestoneTimeoutRef = useRef(null);
  const gamepadRef = useRef({ fire: false, up: false });
  const readySeedRef = useRef(null);
  const scoreFlashTimeoutRef = useRef(null);

  const [birdSkin, setBirdSkin] = useState(() =>
    readNumber(STORAGE_KEYS.birdSkin, 0, { min: 0 }),
  );
  const [pipeSkinIndex, setPipeSkinIndex] = useState(() =>
    readNumber(STORAGE_KEYS.pipeSkin, 0, { min: 0 }),
  );
  const [settings, setSettings] = useState(() => ({
    ...SETTINGS_DEFAULTS,
    gravityVariant: readNumber(STORAGE_KEYS.gravity, SETTINGS_DEFAULTS.gravityVariant, {
      min: 0,
      max: GRAVITY_VARIANTS.length - 1,
    }),
    practiceMode: readBoolean(STORAGE_KEYS.practice, SETTINGS_DEFAULTS.practiceMode),
    showGhost: readBoolean(STORAGE_KEYS.ghost, SETTINGS_DEFAULTS.showGhost),
    reducedMotion: readBoolean(STORAGE_KEYS.reducedMotion, prefersReducedMotion),
    highHz: readBoolean(STORAGE_KEYS.highHz, SETTINGS_DEFAULTS.highHz),
    showHitbox: readBoolean(STORAGE_KEYS.hitbox, SETTINGS_DEFAULTS.showHitbox),
    sfxEnabled: readBoolean(STORAGE_KEYS.sfx, SETTINGS_DEFAULTS.sfxEnabled),
  }));
  const settingsRef = useRef(settings);

  const [gameState, setGameState] = useState('menu');
  const [layoutPaused, setLayoutPaused] = useState(false);
  const [focusPaused, setFocusPaused] = useState(false);
  const [score, setScore] = useState(0);
  const [scoreFlash, setScoreFlash] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [bestOverall, setBestOverall] = useState(0);
  const [leaderboard, setLeaderboard] = useState([]);
  const [ghostRun, setGhostRun] = useState(null);
  const [differences, setDifferences] = useState([]);
  const [milestoneMessage, setMilestoneMessage] = useState(null);
  const renderOptionsRef = useRef(null);
  const replaying = useRef(false);

  const [mapping, setKey] = useInputMapping('flappy-bird', {
    flap: 'Space',
    pause: 'Escape',
  });
  const { playTone } = useGameAudio();

  // Paint immediately with the canvas fallback. A failed cosmetic image
  // must never prevent the first input or leave a game stuck on loading.
  const [birdFrames] = useState(() =>
    BIRD_ANIMATION_FRAMES.map(frames => typeof Image === 'undefined' ? [] : frames.map(src => {
      const image = new Image();
      image.src = src;
      return image;
    })),
  );

  const isPaused = layoutPaused || focusPaused;

  const announce = useCallback((message) => {
    if (liveRef.current) {
      liveRef.current.textContent = message;
    }
  }, []);

  const focusCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    requestAnimationFrame(() => {
      canvas.focus();
    });
  }, [canvasRef]);

  const syncLeaderboard = useCallback(
    (gravityName) => {
      const scores = listGhostOptions(gravityName);
      setLeaderboard(buildScoreEntries(scores.slice(0, 5)));
    },
    [],
  );

  const updateBestRun = useCallback(
    (gravityName) => {
      const bestRun = loadBestRun(gravityName);
      setGhostRun(bestRun);
      setBestScore(bestRun?.score ?? 0);
      syncLeaderboard(gravityName);
    },
    [syncLeaderboard],
  );

  useEffect(() => {
    settingsRef.current = settings;
    if (engineRef.current) {
      engineRef.current.applySettings({
        gravityVariant: settings.gravityVariant,
        practiceMode: settings.practiceMode,
        reducedMotion: settings.reducedMotion,
      });
    }
    if (rendererRef.current && engineRef.current) {
      rendererRef.current.reset(
        engineRef.current.state.seed,
        settings.reducedMotion,
      );
    }
  }, [settings]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.birdSkin, String(birdSkin));
  }, [birdSkin]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.pipeSkin, String(pipeSkinIndex));
  }, [pipeSkinIndex]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.gravity, String(settings.gravityVariant));
  }, [settings.gravityVariant]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.practice, settings.practiceMode ? '1' : '0');
  }, [settings.practiceMode]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.ghost, settings.showGhost ? '1' : '0');
  }, [settings.showGhost]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.reducedMotion, settings.reducedMotion ? '1' : '0');
  }, [settings.reducedMotion]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.highHz, settings.highHz ? '1' : '0');
  }, [settings.highHz]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.hitbox, settings.showHitbox ? '1' : '0');
  }, [settings.showHitbox]);

  useEffect(() => {
    writeValue(STORAGE_KEYS.sfx, settings.sfxEnabled ? '1' : '0');
  }, [settings.sfxEnabled]);

  useEffect(() => {
    migrateLegacyFlappyRecords(GRAVITY_VARIANTS.map((variant) => variant.name));
    setBestOverall(readHighScore());
  }, []);

  useEffect(() => {
    const gravityName = GRAVITY_VARIANTS[settings.gravityVariant]?.name;
    if (!gravityName) return;
    updateBestRun(gravityName);
  }, [settings.gravityVariant, updateBestRun]);

  useEffect(() => {
    if (!rendererRef.current) {
      rendererRef.current = createFlappyRenderer(GAME_WIDTH, GAME_HEIGHT);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctxRef.current = ctx;
    if (!engineRef.current) {
      engineRef.current = createFlappyEngine({
        settings: {
          gravityVariant: settingsRef.current.gravityVariant,
          practiceMode: settingsRef.current.practiceMode,
          reducedMotion: settingsRef.current.reducedMotion,
        },
      });
    }
    rendererRef.current?.reset(
      engineRef.current.state.seed,
      settingsRef.current.reducedMotion,
    );
  }, [canvasRef]);

  const enterReady = useCallback(() => {
    if (!engineRef.current) return;
    const seed = Date.now();
    readySeedRef.current = seed;
    engineRef.current.reset(seed);
    engineRef.current.setReplay(null);
    replaying.current = false;
    lastRunRef.current = null;
    setScore(0);
    setScoreFlash(false);
    setMilestoneMessage(null);
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
    }
    setGameState('ready');
    frameAccumulatorRef.current = 0;
    rendererRef.current?.reset(seed, settingsRef.current.reducedMotion);
    announce('Get ready. Tap, click or use the flap key.');
    focusCanvas();
  }, [announce, focusCanvas]);

  const startGame = useCallback(() => {
    if (!engineRef.current) return;
    const seed = readySeedRef.current ?? Date.now();
    readySeedRef.current = null;
    engineRef.current.start(seed);
    engineRef.current.flap();
    replaying.current = false;
    setGameState('running');
    frameAccumulatorRef.current = 0;
    rendererRef.current?.reset(engineRef.current.state.seed, settingsRef.current.reducedMotion);
    announce('Score: 0');
    focusCanvas();
  }, [announce, focusCanvas]);

  const restartGame = useCallback(() => {
    enterReady();
  }, [enterReady]);

  const returnToMenu = useCallback(() => {
    setGameState('skins');
  }, []);

  const handleGameOver = useCallback(
    (runData) => {
      setDifferences(settingsRef.current.showGhost ? ghostDeltas(runData.crossings, ghostRun) : []);
      setGameState('gameover');
      if (replaying.current) {
        replaying.current = false;
        announce('Replay complete.');
        return;
      }
      lastRunRef.current = runData;
      if (runData.score > 0) {
        const gravityName = GRAVITY_VARIANTS[settingsRef.current.gravityVariant]?.name;
        if (gravityName) {
          recordRun(gravityName, {
            score: runData.score,
            pos: runData.positions,
            crossings: runData.crossings,
          });
          updateBestRun(gravityName);
        }
      }
      setBestOverall((prev) => {
        const next = Math.max(prev, runData.score);
        if (next !== prev) writeHighScore(next);
        return next;
      });
      announce(`Game over. Final score: ${runData.score}`);
    },
    [announce, ghostRun, updateBestRun],
  );

  const startReplay = useCallback(() => {
    const lastRun = lastRunRef.current;
    if (!lastRun || !engineRef.current) return;
    replaying.current = true;
    engineRef.current.start(lastRun.seed);
    engineRef.current.setReplay(lastRun.flaps || []);
    setScore(0);
    setScoreFlash(false);
    setMilestoneMessage(null);
    if (milestoneTimeoutRef.current) {
      clearTimeout(milestoneTimeoutRef.current);
    }
    setGameState('running');
    frameAccumulatorRef.current = 0;
    rendererRef.current?.reset(
      engineRef.current.state.seed,
      settingsRef.current.reducedMotion,
    );
    announce('Score: 0');
    focusCanvas();
  }, [announce, focusCanvas]);

  const handlePauseChange = useCallback(
    (nextPaused) => {
      setLayoutPaused(nextPaused);
      if (!nextPaused) focusCanvas();
    },
    [focusCanvas],
  );

  const matchesKey = useCallback((event, key) => {
    if (!key) return false;
    const target = key.toLowerCase();
    return (
      event.key.toLowerCase() === target ||
      event.code.toLowerCase() === target
    );
  }, []);


  const playFlappySfx = useCallback(
    (kind) => {
      if (!settingsRef.current.sfxEnabled || !isWindowFocused || isPaused || gameState === 'menu') {
        return;
      }

      if (kind === 'flap') {
        setTimeout(() => {
          playTone(880, {
            duration: 0.04,
            volume: 0.12,
            type: 'triangle',
            attack: 0.005,
            release: 0.03,
          });
        }, 0);
        return;
      }

      if (kind === 'score') {
        playTone(1046, { duration: 0.06, volume: 0.14, type: 'sine', attack: 0.004, release: 0.04 });
        return;
      }

      if (kind === 'crash') {
        playTone(200, {
          duration: 0.12,
          volume: 0.18,
          type: 'sawtooth',
          attack: 0.005,
          release: 0.07,
        });
        return;
      }

      if (kind === 'gameOver') {
        playTone(440, { duration: 0.07, volume: 0.13, type: 'triangle', attack: 0.005, release: 0.05 });
        setTimeout(() => {
          playTone(330, {
            duration: 0.09,
            volume: 0.14,
            type: 'triangle',
            attack: 0.005,
            release: 0.06,
          });
        }, 120);
        return;
      }

      if (kind === 'milestone') {
        playTone(1320, { duration: 0.05, volume: 0.12, type: 'sine', attack: 0.004, release: 0.03 });
      }
    },
    [gameState, isPaused, isWindowFocused, playTone],
  );

  const handleFlapAction = useCallback(() => {
    if (!isWindowFocused || isPaused) return;
    if (gameState === 'skins' || replaying.current) return;
    if (gameState === 'menu' || gameState === 'ready') {
      startGame();
      return;
    }
    if (gameState === 'gameover') {
      enterReady();
      return;
    }
    engineRef.current?.flap();
    playFlappySfx('flap');
  }, [enterReady, gameState, isPaused, isWindowFocused, playFlappySfx, startGame]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.repeat || isPaused) return;
      if (!shouldHandleGameKey(event, { isFocused: isWindowFocused })) return;
      if (matchesKey(event, mapping?.flap)) {
        consumeGameKey(event);
        handleFlapAction();
        return;
      }
      if (event.key.toLowerCase() === 'r' && gameState === 'gameover') {
        consumeGameKey(event);
        if (lastRunRef.current) {
          startReplay();
        } else {
          restartGame();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    gameState,
    isPaused,
    handleFlapAction,
    isWindowFocused,
    mapping,
    matchesKey,
    restartGame,
    startReplay,
  ]);

  useEffect(() => {
    if (!isWindowFocused) {
      focusPausedRef.current = true;
      setFocusPaused(true);
      return;
    }
    if (isWindowFocused && focusPausedRef.current) {
      focusPausedRef.current = false;
      setFocusPaused(false);
    }
  }, [isWindowFocused]);

  useEffect(() => {
    if (!isWindowFocused || isPaused) return;
    let raf;
    const loop = () => {
      if (isWindowFocused) {
        const pad = pollTwinStick();
        const up = pad.moveY < -0.6;
        const fire = pad.fire;
        const prev = gamepadRef.current;
        if ((fire && !prev.fire) || (up && !prev.up)) {
          handleFlapAction();
        }
        prev.fire = fire;
        prev.up = up;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [handleFlapAction, isWindowFocused, isPaused]);

  const stepFrame = useCallback(
    (delta) => {
      const engine = engineRef.current;
      const renderer = rendererRef.current;
      const ctx = ctxRef.current;
      const renderOptions = renderOptionsRef.current;
      if (!engine || !renderer || !ctx || !renderOptions) return;
      // High-refresh mode changes rendering cadence only, never gravity or pipe speed.
      const stepDuration = settingsRef.current.practiceMode ? 1 / 30 : 1 / 60;
      frameAccumulatorRef.current += delta;

      const advanced = frameAccumulatorRef.current >= stepDuration;
      while (frameAccumulatorRef.current >= stepDuration) {
        const result = engine.step();
        renderer.update(settingsRef.current.reducedMotion);
        if (result?.scored) {
          playFlappySfx('score');
          setScore(engine.state.score);
          announce(`Score: ${engine.state.score}`);
          setScoreFlash(true);
          if (scoreFlashTimeoutRef.current) clearTimeout(scoreFlashTimeoutRef.current);
          scoreFlashTimeoutRef.current = setTimeout(() => {
            setScoreFlash(false);
          }, 300);
        }
        if (result?.milestone) {
          playFlappySfx('milestone');
          const message = `Milestone! ${result.milestone} points`;
          setMilestoneMessage(message);
          if (milestoneTimeoutRef.current) {
            clearTimeout(milestoneTimeoutRef.current);
          }
          milestoneTimeoutRef.current = setTimeout(() => {
            setMilestoneMessage(null);
          }, 2400);
          renderer.spawnParticles(engine.state.bird.x + 10, GAME_HEIGHT / 2, '#8ff7ff', 18, 3);
        }
        if (result?.crash) {
          playFlappySfx('crash');
          renderer.spawnParticles(engine.state.bird.x, engine.state.bird.y, '#fbd34d', 24, 3);
        }
        if (result?.gameOver) {
          playFlappySfx('gameOver');
          handleGameOver(result.gameOver);
          break;
        }
        frameAccumulatorRef.current -= stepDuration;
      }

      if (advanced || settingsRef.current.highHz) renderer.render(ctx, engine.state, renderOptions);
    },
    [announce, handleGameOver, playFlappySfx],
  );

  const shouldRunLoop =
    gameState === 'running' &&
    isWindowFocused &&
    !isPaused;

  useEffect(() => {
    if (gameState !== 'running') return;
    if (!shouldRunLoop) return;
    let raf;
    let last = performance.now();
    const loop = (now) => {
      const delta = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      stepFrame(delta);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameState, shouldRunLoop, stepFrame]);

  useEffect(() => {
    if (gameState === 'running' || gameState === 'gameover' || settings.reducedMotion) return;
    if (!isWindowFocused || isPaused) return;
    const renderer = rendererRef.current;
    const ctx = ctxRef.current;
    const renderOptions = renderOptionsRef.current;
    const engine = engineRef.current;
    if (!renderer || !ctx || !renderOptions || !engine) return;
    let raf;
    let last = performance.now();
    const loop = (now) => {
      const delta = now - last;
      if (delta >= 1000 / 30) {
        renderer.update(settingsRef.current.reducedMotion);
        renderer.render(ctx, engine.state, renderOptions);
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameState, isPaused, isWindowFocused, settings.reducedMotion]);

  useEffect(() => {
    if (gameState !== 'running' || shouldRunLoop) return;
    const engine = engineRef.current;
    const renderer = rendererRef.current;
    const ctx = ctxRef.current;
    const renderOptions = renderOptionsRef.current;
    if (!engine || !renderer || !ctx || !renderOptions) return;
    renderer.render(ctx, engine.state, renderOptions);
  }, [gameState, shouldRunLoop]);

  useEffect(() => {
    renderOptionsRef.current = {
      width: GAME_WIDTH,
      height: GAME_HEIGHT,
      pipeSkins: PIPE_SKINS,
      birdFrames,
      birdSkinIndex: birdSkin,
      pipeSkinIndex,
      showHitbox: settingsRef.current.showHitbox,
      showGhost: settingsRef.current.showGhost,
      ghostRun,
      reducedMotion: settingsRef.current.reducedMotion,
      practiceMode: settingsRef.current.practiceMode,
    };
  }, [birdFrames, birdSkin, ghostRun, pipeSkinIndex, settings]);

  useEffect(() => () => {
    if (milestoneTimeoutRef.current) clearTimeout(milestoneTimeoutRef.current);
    if (scoreFlashTimeoutRef.current) clearTimeout(scoreFlashTimeoutRef.current);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const paint = () => {
      if (rendererRef.current && ctxRef.current && renderOptionsRef.current && engineRef.current) {
        rendererRef.current.render(ctxRef.current, engineRef.current.state, renderOptionsRef.current);
      }
    };
    paint();
    if (!canvas) return;
    const frames = birdFrames.flat();
    frames.forEach(image => image.addEventListener('load', paint));
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(paint);
    observer?.observe(canvas);
    return () => {
      frames.forEach(image => image.removeEventListener('load', paint));
      observer?.disconnect();
    };
  }, [canvasRef, birdFrames, birdSkin, pipeSkinIndex, gameState, settings, isPaused]);

  const settingsPanel = (
    <div className="space-y-4 text-sm text-slate-100">
      <label className="flex flex-col text-sm">
        <span className="text-xs uppercase tracking-widest text-white/60">Bird Skin</span>
        <select
          className="mt-1 rounded border border-white/20 bg-white/90 px-3 py-2 text-black"
          value={birdSkin}
          onChange={(e) => setBirdSkin(parseInt(e.target.value, 10))}
          aria-label="Bird Skin"
        >
          {BIRD_SKINS.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col text-sm">
        <span className="text-xs uppercase tracking-widest text-white/60">Pipe Skin</span>
        <select
          className="mt-1 rounded border border-white/20 bg-white/90 px-3 py-2 text-black"
          value={pipeSkinIndex}
          onChange={(e) => setPipeSkinIndex(parseInt(e.target.value, 10))}
          aria-label="Pipe Skin"
        >
          {PIPE_SKINS.map((_, i) => (
            <option key={i} value={i}>
              {`Skin ${i + 1}`}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary className="cursor-pointer">High scores</summary>

        <p className="text-sm text-white/70">
          Best overall:{' '}
          <span className="font-semibold text-white">{bestOverall}</span>
        </p>
        <ul className="mt-3 space-y-1 text-sm">
          {leaderboard.length ? (
            leaderboard.map(({ id, score: entryScore }) => (
              <li key={id} className="flex items-center justify-between rounded bg-black/30 px-3 py-1">
                <span className="font-semibold uppercase tracking-wide text-white/80">Run</span>
                <span>{entryScore}</span>
              </li>
            ))
          ) : (
            <li className="rounded bg-black/30 px-3 py-2 text-white/60">
              No runs recorded yet.
            </li>
          )}
        </ul>
      </details>
      <div className="space-y-2">
        <label className="flex flex-col text-sm">
          <span className="text-xs uppercase tracking-widest text-white/60">Difficulty</span>
          <select
            className="mt-1 rounded border border-white/20 bg-white/90 px-3 py-2 text-black"
            value={settings.gravityVariant}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                gravityVariant: parseInt(e.target.value, 10),
              }))
            }
          >
            {GRAVITY_VARIANTS.map((variant, index) => (
              <option key={variant.name} value={index}>
                {variant.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Practice mode</span>
            <span className="block text-xs text-white/60">
              Wider gaps with relaxed collisions.
            </span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="Practice mode"
            checked={settings.practiceMode}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                practiceMode: e.target.checked,
              }))
            }
          />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Ghost run</span>
            <span className="block text-xs text-white/60">Overlay best run.</span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="Ghost run"
            checked={settings.showGhost}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                showGhost: e.target.checked,
              }))
            }
          />
        </label>
      </div>
      <div className="space-y-2">
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Reduced motion</span>
            <span className="block text-xs text-white/60">
              Calms background animation.
            </span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="Reduced motion"
            checked={settings.reducedMotion}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                reducedMotion: e.target.checked,
              }))
            }
          />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">120 Hz mode</span>
            <span className="block text-xs text-white/60">Higher refresh rate.</span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="120 Hz mode"
            checked={settings.highHz}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                highHz: e.target.checked,
              }))
            }
          />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Sound effects</span>
            <span className="block text-xs text-white/60">Adds flap/score/crash audio cues.</span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="Sound effects"
            checked={settings.sfxEnabled}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                sfxEnabled: e.target.checked,
              }))
            }
          />
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="font-semibold">Hitbox overlay</span>
            <span className="block text-xs text-white/60">Debug collision bounds.</span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-white/40 bg-white/80 text-sky-500 focus:ring-sky-400"
            aria-label="Hitbox overlay"
            checked={settings.showHitbox}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                showHitbox: e.target.checked,
              }))
            }
          />
        </label>
      </div>
      <div className="space-y-2">
        <div className="text-xs uppercase tracking-widest text-white/60">Controls</div>
        <InputRemap
          mapping={mapping}
          setKey={setKey}
          actions={{ flap: 'Space', pause: 'Escape' }}
        />
      </div>
    </div>
  );

  const medal = (() => {
    if (score >= 40) return { label: 'Platinum', color: 'from-slate-200 to-slate-400' };
    if (score >= 30) return { label: 'Gold', color: 'from-yellow-300 to-amber-500' };
    if (score >= 20) return { label: 'Silver', color: 'from-slate-200 to-slate-500' };
    if (score >= 10) return { label: 'Bronze', color: 'from-amber-400 to-orange-600' };
    return null;
  })();

  return (
    <GameLayout
      gameId="flappy-bird"
      score={score}
      highScore={bestScore}
      onPauseChange={handlePauseChange}
      onRestart={restartGame}
      pauseHotkeys={[mapping?.pause || 'Escape']}
      settingsPanel={settingsPanel}
      isFocused={isWindowFocused}
    >
      <div className={styles.field}>
        {milestoneMessage && (
          <div className="pointer-events-none absolute left-1/2 top-8 z-30 -translate-x-1/2 rounded-full bg-white/20 px-4 py-2 text-sm font-semibold uppercase tracking-widest text-yellow-200 shadow-lg backdrop-blur transition-opacity duration-300">
            {milestoneMessage}
          </div>
        )}
        {gameState === 'running' && (
          <div
            className={`pointer-events-none absolute left-1/2 top-6 z-30 -translate-x-1/2 text-5xl font-bold tracking-widest text-white drop-shadow-lg transition-transform duration-150 ${
              scoreFlash ? 'scale-110' : 'scale-100'
            }`}
          >
            {score}
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="h-full w-full touch-none bg-black focus:outline-none focus:ring-2 focus:ring-sky-400"
          role="img"
          aria-label="Flappy Bird game"
          tabIndex={0}
          onPointerDown={(event) => {
            if (event.cancelable) event.preventDefault();
            if (event.button === 0) handleFlapAction();
          }}
        />

        {(gameState === 'menu' || gameState === 'ready') && (
          <div className={styles.hint}>
            {gameState === 'menu' ? (
              <button type="button" className={styles.start} onClick={enterReady}>Start</button>
            ) : <strong>Get Ready</strong>}
            <span>{isTouch ? 'Tap to flap' : `Click or press ${shortGameKey(mapping.flap)} to flap`}</span>
          </div>
        )}
        {gameState !== 'skins' && gameState !== 'gameover' && (
          <>
            <div className={styles.badge}>{settings.practiceMode ? 'Practice' : 'Best flight'} · {bestScore}</div>
            <button type="button" className={styles.flap} aria-label="Flap"
              onPointerDown={event => {
                if (event.button !== 0) return;
                event.preventDefault();
                handleFlapAction();
              }}
              onClick={event => { if (event.detail === 0) handleFlapAction(); }}>
              Flap
            </button>
          </>
        )}
        {gameState === 'skins' && (
          <div className={styles.shade}>
            <div className={styles.results}>
              <button type="button" onClick={enterReady} className={styles.start}>Play Again</button>
              {settingsPanel}
            </div>
          </div>
        )}
        {gameState === 'gameover' && (
          <div className={styles.shade}>
            <div className={styles.results}>
              <h3>Game Over</h3>
              <div className={styles.scores}>
                <span>Score<strong>{score}</strong></span>
                <span>Best<strong>{bestScore}</strong></span>
                <span>Overall<strong>{bestOverall}</strong></span>
              </div>
              {differences.length > 0 && (
                    <div className="max-h-20 overflow-y-auto text-sm" aria-label="Score compared with ghost" role="group">
                      <strong>Score vs ghost</strong>
                      {differences.map((diff, index) => (
                        <p key={index}>Obstacle {index + 1} · {diff === 0 ? 'Even (0)' : `${diff > 0 ? '+' : ''}${diff}`}</p>
                      ))}
                    </div>
                  )}
                  {medal && <p><span className={`inline-block mr-2 h-3 w-3 rounded-full bg-gradient-to-br ${medal.color}`} />{medal.label} Medal</p>}
              <button type="button" onClick={enterReady} className={styles.start}>Play Again</button>
              <div className={styles.links}>
                {lastRunRef.current && <button type="button" title="R" onClick={startReplay}>Replay Last</button>}
                <button type="button" onClick={returnToMenu}>Change Skins</button>
              </div>
            </div>
          </div>
        )}
        <div ref={liveRef} className="sr-only" aria-live="polite" />
      </div>
    </GameLayout>
  );
};

export default FlappyBird;
