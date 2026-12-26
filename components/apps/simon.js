import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { Howl } from "howler";
import seedrandom from "seedrandom";
import GameLayout from "./GameLayout";
import { shouldHandleGameKey } from "../../utils/gameInput";
import usePersistentState from "../../hooks/usePersistentState";
import usePrefersReducedMotion from "../../hooks/usePrefersReducedMotion";
import { vibrate } from "./Games/common/haptics";
import {
  getAudioContext,
  playColorTone,
  createToneSchedule,
} from "../../utils/audio";
import TempoSelector, {
  isValidTempo,
} from "../../games/simon/components/TempoSelector";
import {
  handleInput,
  handleTimeout,
  initialSimonState,
  inputWindowMs,
  playbackComplete,
  replayAfterStrike,
  replaySequence,
  startGame,
  stepSeconds,
} from "../../games/simon/logic";

const padStyles = [
  {
    id: "green",
    color: { base: "bg-green-700", active: "bg-green-500" },
    colorblind: { base: "bg-emerald-700", active: "bg-emerald-500" },
    symbol: "▲",
    label: "green",
    pattern:
      "repeating-linear-gradient(45deg, rgba(255,255,255,0.2) 0, rgba(255,255,255,0.2) 10px, transparent 10px, transparent 20px)",
  },
  {
    id: "red",
    color: { base: "bg-red-700", active: "bg-red-500" },
    colorblind: { base: "bg-orange-700", active: "bg-orange-500" },
    symbol: "■",
    label: "red",
    pattern:
      "repeating-linear-gradient(-45deg, rgba(255,255,255,0.2) 0, rgba(255,255,255,0.2) 10px, transparent 10px, transparent 20px)",
  },
  {
    id: "yellow",
    color: { base: "bg-yellow-500", active: "bg-yellow-300" },
    colorblind: { base: "bg-purple-700", active: "bg-purple-500" },
    symbol: "●",
    label: "yellow",
    pattern:
      "repeating-linear-gradient(0deg, rgba(255,255,255,0.2) 0, rgba(255,255,255,0.2) 10px, transparent 10px, transparent 20px)",
  },
  {
    id: "blue",
    color: { base: "bg-blue-700", active: "bg-blue-500" },
    colorblind: { base: "bg-teal-700", active: "bg-teal-500" },
    symbol: "◆",
    label: "blue",
    pattern:
      "repeating-linear-gradient(90deg, rgba(255,255,255,0.2) 0, rgba(255,255,255,0.2) 10px, transparent 10px, transparent 20px)",
  },
];

const ERROR_SOUND_SRC =
  "data:audio/wav;base64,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";

const SIMON_MODES = ["classic", "speed", "colorblind", "endless"];
const PLAY_MODES = ["normal", "strict"];
const TIMING_MODES = ["relaxed", "strict"];

const isOneOf = (values) => (value) =>
  typeof value === "string" && values.includes(value);
const isSimonMode = isOneOf(SIMON_MODES);
const isPlayMode = isOneOf(PLAY_MODES);
const isTiming = isOneOf(TIMING_MODES);

const getLeaderboardKey = (opts) =>
  `${opts.mode}-${opts.timing}-${opts.playMode}`;

const reducer = (state, action) => {
  switch (action.type) {
    case "RESET":
      return initialSimonState;
    case "START":
      return startGame(state, action.options);
    case "PLAYBACK_DONE":
      return playbackComplete(state);
    case "INPUT":
      return handleInput(state, action.pad, action.options);
    case "TIMEOUT":
      return handleTimeout(state, action.options);
    case "REPLAY":
      return replayAfterStrike(state);
    case "REPLAY_SEQUENCE":
      return replaySequence(state);
    default:
      return state;
  }
};

const shufflePads = (seed) => {
  const rng = seedrandom(seed || undefined);
  const shuffled = [...padStyles];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const isUsableNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const normalizeLeaderboard = (prev) => {
  if (!prev || typeof prev !== "object") return {};
  const next = {};
  for (const [key, value] of Object.entries(prev)) {
    if (Array.isArray(value)) {
      next[key] = value.filter(isUsableNumber);
    }
  }
  return next;
};

const Simon = ({ windowMeta } = {}) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const prefersReducedMotion = usePrefersReducedMotion();

  const [pads, setPads] = useState(padStyles);
  const [gameState, dispatch] = useReducer(reducer, initialSimonState);
  const [activePad, setActivePad] = useState(null);
  const [paused, setPaused] = useState(false);

  const [mode, setMode] = usePersistentState(
    "simon_mode",
    "classic",
    isSimonMode,
  );
  const [tempo, setTempo] = usePersistentState(
    "simon:tempo",
    100,
    isValidTempo,
  );
  const [seed, setSeed] = usePersistentState("simon_seed", "");
  const [playMode, setPlayMode] = usePersistentState(
    "simon_play_mode",
    "normal",
    isPlayMode,
  );
  const [timing, setTiming] = usePersistentState(
    "simon_timing",
    "relaxed",
    isTiming,
  );
  const [randomPalette, setRandomPalette] = usePersistentState(
    "simon_random_palette",
    false,
  );

  const [striped, setStriped] = usePersistentState("simon_striped", false);
  const [thickOutline, setThickOutline] = usePersistentState(
    "simon_thick_outline",
    false,
  );
  const [audioOnly, setAudioOnly] = usePersistentState(
    "simon_audio_only",
    false,
  );
  const [colorblindPalette, setColorblindPalette] = usePersistentState(
    "simon_colorblind_palette",
    false,
  );

  const [leaderboard, setLeaderboard] = usePersistentState(
    "simon_leaderboard",
    {},
  );
  const [errorFlash, setErrorFlash] = useState(false);
  const [audioError, setAudioError] = useState(null);

  const errorSound = useRef(null);
  const timersRef = useRef([]);
  const inputTimerRef = useRef(null);
  const roundRef = useRef(gameState.roundId);
  const flashTimer = useRef(null);

  useEffect(() => {
    roundRef.current = gameState.roundId;
  }, [gameState.roundId]);

  const pendingOptions = useMemo(
    () => ({
      mode,
      tempoBpm: tempo,
      playMode,
      timing,
      seed: typeof seed === "string" ? seed.trim() : "",
    }),
    [mode, tempo, playMode, timing, seed],
  );

  const [activeOptions, setActiveOptions] = useState(pendingOptions);

  const activeKey = useMemo(
    () => getLeaderboardKey(activeOptions),
    [activeOptions],
  );
  const scores = useMemo(() => {
    const normalized = normalizeLeaderboard(leaderboard);
    const list = normalized[activeKey];
    return Array.isArray(list) ? list.slice(0, 5) : [];
  }, [leaderboard, activeKey]);

  const gameBusy =
    gameState.phase !== "idle" && gameState.phase !== "gameover";
  const canPress = !paused && gameState.phase === "input";
  const canReplay =
    !paused && gameState.phase === "input" && gameState.sequence.length > 0;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    clearTimeout(flashTimer.current);
    if (inputTimerRef.current) {
      clearTimeout(inputTimerRef.current);
      inputTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearTimers();
    errorSound.current?.unload();
    errorSound.current = null;
  }, [clearTimers]);

  useEffect(() => {
    if (!paused) return;
    clearTimers();
    setActivePad(null);
    setErrorFlash(false);
  }, [paused, clearTimers]);

  const ensureAudioReady = useCallback(() => {
    try {
      const ctx = getAudioContext();
      ctx?.resume?.()?.catch(() => setAudioError("Sound unavailable. Follow the lights."));
      setAudioError(null);
      return ctx;
    } catch {
      setAudioError(
        "Audio is blocked or unavailable. Visual-only playback will be used.",
      );
      return null;
    }
  }, []);

  const flashPad = useCallback((idx, durationSeconds) => {
    // A dark gap makes consecutive presses of the same pad distinct. An
    // older timeout must never switch off a newer light.
    clearTimeout(flashTimer.current);
    setActivePad(idx);
    flashTimer.current = setTimeout(() => setActivePad(null), durationSeconds * 690);
  }, []);

  const updateHighScores = useCallback(
    (score, opts) => {
      if (!isUsableNumber(score) || score <= 0) return;
      const key = getLeaderboardKey(opts || activeOptions);
      setLeaderboard((prev) => {
        const normalized = normalizeLeaderboard(prev);
        const current = Array.isArray(normalized[key])
          ? [...normalized[key]]
          : [];
        current.push(score);
        current.sort((a, b) => b - a);
        return { ...normalized, [key]: current.slice(0, 5) };
      });
    },
    [activeOptions, setLeaderboard],
  );

  const commitScoreIfNeeded = useCallback(() => {
    if (
      gameState.score > 0 &&
      gameState.phase !== "idle" &&
      gameState.phase !== "gameover"
    ) {
      updateHighScores(gameState.score, activeOptions);
    }
  }, [activeOptions, gameState.phase, gameState.score, updateHighScores]);

  useEffect(() => {
    if (paused) return;
    let timer, replayTimer;

    if (
      (gameState.phase === "strike" || gameState.phase === "gameover") &&
      gameState.lastError
    ) {
      if (!errorSound.current) {
        errorSound.current = new Howl({ src: [ERROR_SOUND_SRC] });
      }
      errorSound.current.play();
      if (!prefersReducedMotion) vibrate(100);
      setErrorFlash(true);
      timer = setTimeout(() => setErrorFlash(false), 600);
      timersRef.current.push(timer);
    }

    if (gameState.phase === "strike" && activeOptions.playMode === "normal") {
      replayTimer = setTimeout(() => dispatch({ type: "REPLAY" }), 600);
      timersRef.current.push(replayTimer);
    }

    return () => {
      clearTimeout(timer);
      clearTimeout(replayTimer);
    };
  }, [
    activeOptions.playMode,
    gameState.phase,
    gameState.lastError,
    paused,
    prefersReducedMotion,
  ]);

  const prevPhaseRef = useRef(gameState.phase);
  useEffect(() => {
    if (prevPhaseRef.current !== "gameover" && gameState.phase === "gameover") {
      updateHighScores(gameState.score, activeOptions);
    }
    prevPhaseRef.current = gameState.phase;
  }, [activeOptions, gameState.phase, gameState.score, updateHighScores]);

  useEffect(() => {
    if (paused) return;
    if (gameState.phase !== "playback" || gameState.sequence.length === 0) return;

    clearTimers();
    setAudioError(null);

    const duration = stepSeconds(activeOptions, gameState.sequence.length);
    // Keep long rounds playable. The shortest beat is still 200 ms.
    const ramp = Math.max(.97, (.2 / duration) ** (1 / Math.max(1, gameState.sequence.length - 1)));
    const times = createToneSchedule(gameState.sequence.length + 1, .18, duration, ramp);
    const ctx = ensureAudioReady();

    gameState.sequence.forEach((idx, i) => {
      const handle = setTimeout(() => {
        if (roundRef.current !== gameState.roundId) return;
        const step = times[i + 1] - times[i];
        flashPad(idx, step);
        if (ctx) {
          // Queue just this cue. Pausing or restarting cancels all later notes
          // without suspending the audio context used by other games.
          try {
            playColorTone(idx, ctx.currentTime + .002, step * .72);
          } catch {
            setAudioError("Sound unavailable. Follow the lights.");
          }
        }
      }, times[i] * 1000);
      timersRef.current.push(handle);
    });

    const completion = setTimeout(() => {
      if (roundRef.current !== gameState.roundId) return;
      dispatch({ type: "PLAYBACK_DONE" });
    }, times[times.length - 1] * 1000 + 80);
    timersRef.current.push(completion);
    return clearTimers;
  }, [
    activeOptions,
    clearTimers,
    ensureAudioReady,
    flashPad,
    gameState.phase,
    gameState.roundId,
    gameState.sequence,
    paused,
  ]);

  useEffect(() => {
    if (paused || gameState.phase !== "input") {
      if (inputTimerRef.current) {
        clearTimeout(inputTimerRef.current);
        inputTimerRef.current = null;
      }
      return;
    }

    const windowMs = inputWindowMs(activeOptions, gameState.sequence.length);
    if (!windowMs) return;

    if (inputTimerRef.current) clearTimeout(inputTimerRef.current);
    const roundId = gameState.roundId;

    const timer = setTimeout(() => {
      if (roundRef.current !== roundId) return;
      dispatch({ type: "TIMEOUT", options: activeOptions });
    }, windowMs);

    inputTimerRef.current = timer;
  }, [
    activeOptions,
    gameState.phase,
    gameState.inputIndex,
    gameState.roundId,
    gameState.sequence.length,
    paused,
  ]);

  const pressPad = useCallback(
    (idx) => {
      if (!canPress) return;

      const duration = stepSeconds(activeOptions, gameState.sequence.length);
      flashPad(idx, duration);

      const ctx = ensureAudioReady();
      if (ctx) {
        try {
          const start = ctx.currentTime + 0.001;
          playColorTone(idx, start, duration);
        } catch {
          setAudioError(
            "Audio playback failed. Visual-only playback will be used.",
          );
        }
      }

      dispatch({ type: "INPUT", pad: idx, options: activeOptions });
    },
    [
      activeOptions,
      canPress,
      ensureAudioReady,
      flashPad,
      gameState.sequence.length,
    ],
  );

  const handlePadPointerDown = useCallback(
    (idx) => (event) => {
      event.preventDefault();
      if (event.button !== 0 || event.isPrimary === false) return;
      pressPad(idx);
    },
    [pressPad],
  );

  const handlePadClick = useCallback(
    (idx) => (event) => {
      // Pointer presses are handled at contact, including long presses.
      if (event.detail !== 0) return;
      pressPad(idx);
    },
    [pressPad],
  );

  const handlePadKeyDown = useCallback(
    (idx) => (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) pressPad(idx);
      }
    },
    [pressPad],
  );

  const handleStart = useCallback(() => {
    commitScoreIfNeeded();
    clearTimers();
    setActivePad(null);
    setErrorFlash(false);
    setAudioError(null);

    const nextOptions = pendingOptions;
    setActiveOptions(nextOptions);
    setPads(randomPalette ? shufflePads(nextOptions.seed) : padStyles);

    ensureAudioReady();
    dispatch({ type: "START", options: nextOptions });
  }, [
    clearTimers,
    commitScoreIfNeeded,
    ensureAudioReady,
    pendingOptions,
    randomPalette,
  ]);

  const handleRestart = useCallback(() => {
    commitScoreIfNeeded();
    clearTimers();
    setActivePad(null);
    setErrorFlash(false);
    setAudioError(null);
    dispatch({ type: "RESET" });
    setActiveOptions(pendingOptions);
    setPads(padStyles);
  }, [clearTimers, commitScoreIfNeeded, pendingOptions]);

  const handleReplay = useCallback(() => {
    if (!canReplay) return;
    clearTimers();
    setActivePad(null);
    dispatch({ type: "REPLAY_SEQUENCE" });
  }, [canReplay, clearTimers]);

  useEffect(() => {
    const isModalOpen = () =>
      typeof document !== "undefined" &&
      !!document.querySelector('[role="dialog"][aria-modal="true"]');

    const keyToPad = {
      1: 0,
      2: 1,
      3: 2,
      4: 3,
      q: 0,
      w: 1,
      a: 2,
      s: 3,
    };

    const onKeyDown = (event) => {
      if (event.repeat) return;
      if (paused) return;
      if (isModalOpen()) return;
      if (!shouldHandleGameKey(event, { isFocused })) return;

      const key = (event.key || "").toLowerCase();

      if (key === "n") {
        event.preventDefault();
        handleStart();
        return;
      }
      if (key === "r") {
        event.preventDefault();
        handleRestart();
        return;
      }

      const idx = keyToPad[key];
      if (typeof idx === "number") {
        event.preventDefault();
        pressPad(idx);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRestart, handleStart, paused, pressPad, isFocused]);

  const padClass = useCallback(
    (pad, idx) => {
      const colors =
        audioOnly || activeOptions.mode === "colorblind"
          ? { base: "bg-gray-700", active: "bg-gray-500" }
          : colorblindPalette
            ? pad.colorblind
            : pad.color;

      const isActive = activePad === idx || errorFlash;
      const ring = thickOutline ? "ring-8" : "ring-4";
      const corner =
        idx === 0
          ? "rounded-tl-full"
          : idx === 1
            ? "rounded-tr-full"
            : idx === 2
              ? "rounded-bl-full"
              : "rounded-br-full";

      return `relative h-28 w-28 sm:h-32 sm:w-32 ${corner} flex items-center justify-center text-3xl select-none ${ring} ring-offset-2 ring-offset-gray-950 transition-shadow shadow-inner disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 ${
        isActive
          ? `${colors.active} ring-white`
          : `${colors.base} ring-transparent`
      } before:content-[''] before:absolute before:inset-0 before:rounded-[inherit] before:scale-110 before:opacity-0 before:transition before:duration-200 before:blur-lg before:bg-white ${
        isActive ? "before:opacity-50" : ""
      } ${errorFlash && !prefersReducedMotion ? "animate-pulse" : ""}`;
    },
    [
      activeOptions.mode,
      activePad,
      audioOnly,
      colorblindPalette,
      errorFlash,
      prefersReducedMotion,
      thickOutline,
    ],
  );

  const status = useMemo(() => {
    if (paused) return "Paused";
    if (gameState.phase === "idle") return "Repeat the pattern";
    if (gameState.phase === "playback") return "Watch the lights…";
    if (gameState.phase === "input") return "Your turn";
    if (gameState.phase === "strike") {
      return gameState.lastError === "timeout"
        ? "Time up! Try again."
        : "Wrong pad! Try again.";
    }
    if (gameState.phase === "gameover") {
      return gameState.lastError === "timeout"
        ? "Time up! Game over."
        : "Wrong pad! Game over.";
    }
    return "";
  }, [gameState.lastError, gameState.phase, paused]);

  const settingsPanel = (
    <div className="space-y-3">
      <fieldset className="space-y-3" disabled={gameBusy}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">Mode</label>
          <select
            className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            value={mode}
            onChange={(event) => setMode(event.target.value)}
          >
            <option value="classic">Classic</option>
            <option value="speed">Speed Up</option>
            <option value="colorblind">Colorblind</option>
            <option value="endless">Endless</option>
          </select>

          <input
            className="px-2 py-1 w-32 bg-gray-700 hover:bg-gray-600 rounded"
            placeholder="Seed"
            aria-label="Seed"
            value={seed}
            onChange={(event) => setSeed(event.target.value)}
          />

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Random palette"
              checked={randomPalette}
              onChange={(event) => setRandomPalette(event.target.checked)}
            />
            Random palette
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {["normal", "strict"].map((value) => (
              <button
                key={value}
                onClick={() => setPlayMode(value)}
                className={`px-2 py-1 rounded-full border ${
                  playMode === value
                    ? "bg-gray-600 border-white"
                    : "bg-gray-700 border-gray-500 hover:bg-gray-600"
                }`}
                type="button"
              >
                {value === "strict" ? "Strict" : "Normal"}
              </button>
            ))}
          </div>

          <select
            className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            value={timing}
            onChange={(event) => setTiming(event.target.value)}
          >
            <option value="relaxed">Relaxed timing</option>
            <option value="strict">Strict timing</option>
          </select>

          <span className="text-xs text-white/70">
            Changes apply next Start.
          </span>
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm">Cue speed</legend>
        <TempoSelector tempo={tempo} onTempoChange={(next) => {
          setTempo(next);
          setActiveOptions((options) => ({ ...options, tempoBpm: next }));
        }} />
        <p className="text-xs text-slate-300">Lower BPM slows the lights. The sequence stays the same.</p>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Stripes"
              checked={striped}
              onChange={(event) => setStriped(event.target.checked)}
            />
            Stripes
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Thick outline"
              checked={thickOutline}
              onChange={(event) => setThickOutline(event.target.checked)}
            />
            Thick outline
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Colorblind palette"
              checked={colorblindPalette}
              onChange={(event) => setColorblindPalette(event.target.checked)}
              disabled={audioOnly || activeOptions.mode === "colorblind"}
            />
            Colorblind palette
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label="Audio-only visuals"
              checked={audioOnly}
              onChange={(event) => setAudioOnly(event.target.checked)}
            />
            Audio-only visuals
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            onClick={() => setLeaderboard({})}
          >
            Clear all scores
          </button>

          <button
            type="button"
            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded"
            onClick={() =>
              setLeaderboard((prev) => {
                const normalized = normalizeLeaderboard(prev);
                const next = { ...normalized };
                delete next[activeKey];
                return next;
              })
            }
          >
            Clear this mode
          </button>
        </div>
      </fieldset>

      <div className="text-xs text-white/70">
        Current run: <span className="text-white">{activeKey}</span>
      </div>
    </div>
  );

  return (
    <GameLayout
      gameId="simon"
      isFocused={isFocused}
      onRestart={handleRestart}
      onPauseChange={setPaused}
      stage={gameState.sequence.length}
      score={gameState.score}
      highScore={scores[0] ?? 0}
      settingsPanel={settingsPanel}
    >
      <div className="simon h-full w-full overflow-auto">
        <div className="instrument">
        <div className="bezel">
          <div className="pads">
            {pads.map((pad, idx) => {
              const labelText =
                activeOptions.mode === "colorblind"
                  ? pad.label.toUpperCase()
                  : String(idx + 1);

              return (
                <button
                  key={pad.id}
                  className={padClass(pad, idx)}
                  data-lit={activePad === idx || errorFlash || undefined}
                  data-error={errorFlash || undefined}
                  style={
                    striped && !audioOnly
                      ? { backgroundImage: pad.pattern }
                      : undefined
                  }
                  onPointerDown={handlePadPointerDown(idx)}
                  onClick={handlePadClick(idx)}
                  onKeyDown={handlePadKeyDown(idx)}
                  aria-label={`${pad.label} pad`}
                  aria-keyshortcuts={
                    idx === 0
                      ? "1 Q"
                      : idx === 1
                        ? "2 W"
                        : idx === 2
                          ? "3 A"
                          : "4 S"
                  }
                  disabled={!canPress}
                >
                  <span aria-hidden="true" className="pad-key">{labelText}</span>
                </button>
              );
            })}
          </div>
          <div className="counter" aria-hidden="true">
            <small>Round</small>
            <strong>{gameState.sequence.length || 1}</strong>
          </div>
        </div>

        <div className="info text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="text-sm text-slate-200/90" aria-live="polite" role="status">
            {status}
          </div>
          <div className="cue">
            {gameState.phase === 'input'
              ? `Pad ${gameState.inputIndex + 1} of ${gameState.sequence.length}`
              : gameState.phase === 'gameover'
                ? `Score · ${gameState.score}`
                : 'Tap the pads in the same order.'}
          </div>

          {audioError ? (
            <div className="text-xs text-rose-200 bg-rose-950/30 border border-rose-700/40 rounded px-2 py-1">
              {audioError}
            </div>
          ) : null}

          <div className="actions flex flex-wrap gap-2 justify-center">
            <button
              type="button"
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded"
              onClick={handleStart}
            >
              {gameState.phase === "idle" ? "Start" : "New game"}
            </button>

            <button
              type="button"
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded disabled:opacity-60 disabled:cursor-not-allowed"
              onClick={handleReplay}
              disabled={!canReplay}
            >
              Replay
            </button>
          </div>

          <div className="text-xs text-slate-300/80">
            Use 1–4 or Q W A S · N to start · R to reset
          </div>
        </div>

        <div className="scores text-center">
          <div className="mb-2 text-sm text-white/80">
            Leaderboard (this mode)
          </div>
          {scores.length ? (
            <ol className="list-decimal list-inside text-sm">
              {scores.map((score, i) => (
                <li key={`${score}-${i}`}>{score}</li>
              ))}
            </ol>
          ) : (
            <div className="text-sm text-white/60">No scores yet.</div>
          )}
        </div>
        </div>
        </div>
        <style jsx>{`
          .simon { container: simon / size; color: #f0f7ff; background: radial-gradient(ellipse at 20% 0,#1a3350,#0a1526 70%); }
          .instrument { display: grid; grid-template-columns: minmax(0,1fr); justify-content: center; place-items: center; gap: 16px; min-height: 100%; padding: 15px; }
          .bezel { width: min(100%,max(220px,56cqh),440px); aspect-ratio: 1; position: relative; container-type: inline-size; }
          .pads { width: 100%; height: 100%; padding: 4%; gap: 2.4%; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); grid-template-rows: 1fr 1fr;
            background: linear-gradient(140deg,#304764 0,#0d1829 48%,#1c2c40); box-shadow: inset 0 2px 0 #6985a1,0 5px 0 #050910,0 8px 22px #020815a1; border-radius: 50%; }
          .pads button {
            width: 100%; height: 100%; opacity: 1; touch-action: manipulation;
            background-image: linear-gradient(150deg,#ffffff45,transparent 50%,#00000029);
            box-shadow: inset 0 2px 1px #ffffff50, inset 0 -6px 4px #00000030, 0 3px 1px #03091db3;
            transition: filter .1s linear, transform .11s ease;
          }
          .pads button:disabled { cursor: default; }
          .pads button:enabled:hover { filter: brightness(1.14); }
          .pads button:enabled:active { transform: scale(.97); }
          .pads button[data-lit] { filter: brightness(1.5); outline: 3px solid #fff; outline-offset: -4px; }
          .pads button[data-error] { outline-color: #ff9e91; }
          .pads button:focus-visible { outline: 3px dashed white; outline-offset: -8px; }
          .pads .ring-8 { border: 4px solid #c4e8ff; }
          .pad-key { display: grid; place-items: center; border-radius: 24px; min-width: 11cqw; min-height: 11cqw;
            padding: 0 2cqw; background: #07162da6; font: 700 5.7cqw system-ui; color: white; }
          .counter { display: grid; place-content: center; position: absolute; inset: 34%; border-radius: 50%;
            color: #f2f8ff; text-align: center; background: radial-gradient(circle at 40% 0,#1d3451,#08111f 80%);
            border: 1.6cqw solid #0d192c; box-shadow: inset 0 1px #ffffff40,0 3px 8px #0008; pointer-events: none; }
          .counter small { font-size: 3.4cqw; line-height: 1; color: #a5c7e9; }
          .counter strong { font: 700 10cqw/1.1 system-ui; }
          .info { width: min(100%,340px); }
          .info [role=status] { font-size: clamp(20px,4cqw,28px); font-weight: 700; line-height: 1.15; }
          .cue { font-size: 15px; color: #c4ddf5; }
          .actions button { border-radius: 9px; border: 1px solid #385876; background: #243e5b; min-width: 95px; min-height: 44px; font-weight: 600; }
          .actions button:first-child { color: #071e20; background: #7eedcc; }
          .actions button:enabled:hover { filter: brightness(1.1); }
          .scores { border-top: 1px solid #ffffff22; padding-top: 12px; margin-top: 14px; }
          .scores ol { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
          @container simon (min-width: 520px) {
            .instrument { grid-template-columns: minmax(242px,min(53cqw,max(230px,100cqh - 42px),510px)) minmax(205px,320px); }
            .bezel { width: 100%; }
          }
          @container simon (min-width: 440px) and (max-height: 300px) {
            .instrument { grid-template-columns: clamp(132px,100cqh - 20px,46cqw) minmax(198px,355px); padding: 10px; align-items: start; }
            .bezel { width: 100%; position: sticky; top: 10px; }
            .actions button { min-height: 36px; padding-block: 4px; }
          }
          @media (prefers-reduced-motion: reduce) {
            .pads button, .pads button:before { transition: none; }
          }
        `}</style>
      </div>
    </GameLayout>
  );
};

export default Simon;
