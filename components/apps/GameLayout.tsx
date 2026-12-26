"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import HelpOverlay, { GAME_INSTRUCTIONS } from './HelpOverlay';
import styles from './GameControls.module.css';
import PerfOverlay from './Games/common/perf';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';
import {
  serialize as serializeRng,
  deserialize as deserializeRng,
} from '../../apps/games/rng';
import useInputMapping from './Games/common/input-remap/useInputMapping';
import { consumeGameKey, formatGameKey, shouldHandleGameKey } from '../../utils/gameInput';

interface GameLayoutProps {
  gameId?: string;
  controlHint?: string;
  children: React.ReactNode;
  stage?: number;
  lives?: number;
  score?: number;
  highScore?: number;
  highScoreLabel?: string;
  editor?: React.ReactNode;
  onOverlayChange?: (open: boolean) => void;
  onPauseChange?: (paused: boolean) => void;
  onRestart?: () => void;
  pauseHotkeys?: string[];
  restartHotkeys?: string[];
  settingsPanel?: React.ReactNode;
  isFocused?: boolean;
  recorder?: ReturnType<typeof useInputRecorder>;
}

interface RecordedInput {
  t: number;
  input: unknown;
  rng?: string;
}

type ReplayHandler = (input: any, index: number) => void;

// The game calls this hook above the layout in the component tree. A provider
// inside the toolbar cannot supply a recorder to its parent.
export const useInputRecorder = ({ restoreRng = true, snapshotPlayback = false } = {}) => {
  const log = useRef<RecordedInput[]>([]);
  const handler = useRef<ReplayHandler | null>(null);
  const timer = useRef<number | null>(null);
  const playing = useRef(false);
  const [available, setAvailable] = useState(false);
  const [replaying, setReplaying] = useState(false);

  const record = useCallback((input: unknown) => {
    if (playing.current) return;
    if (!log.current.length) setAvailable(true);
    log.current.push({ t: performance.now(), input, rng: restoreRng ? serializeRng() : undefined });
  }, [restoreRng]);
  const registerReplay = useCallback((callback: ReplayHandler) => {
    handler.current = callback;
  }, []);
  const cancel = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    playing.current = false;
    setReplaying(false);
  }, []);
  const clear = useCallback(() => {
    if (playing.current) return;
    log.current = [];
    setAvailable(false);
  }, []);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  const replay = useCallback(() => {
    if (!handler.current || !log.current.length || playing.current) return;
    playing.current = true;
    setReplaying(true);
    const step = (index: number) => {
      const event = log.current[index];
      if (event.rng !== undefined) deserializeRng(event.rng);
      handler.current?.(event.input, index);
      const next = log.current[index + 1];
      if (!next) {
        if (snapshotPlayback) timer.current = window.setTimeout(cancel, 1000);
        else cancel();
        return;
      }
      const elapsed = next.t - event.t;
      // Snapshot replays can compress idle time without changing simulation results.
      const delay = snapshotPlayback ? Math.min(1000, Math.max(250, elapsed)) : elapsed;
      timer.current = window.setTimeout(() => step(index + 1), delay);
    };
    step(0);
  }, [cancel, snapshotPlayback]);

  return { record, registerReplay, replay, cancel, clear, available, replaying, log };
};

const matchesHotkey = (e: KeyboardEvent, hotkeys: string[]) => {
  const key = e.key.toLowerCase();
  const code = e.code.toLowerCase();
  return hotkeys.some((hotkey) => {
    const match = hotkey.toLowerCase();
    return key === match || code === match;
  });
};

const buttonStyle = 'shrink-0 rounded-md border border-slate-600/70 bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-50 aria-expanded:border-cyan-300';

const icons = {
  Pause: 'M8 5v14M16 5v14',
  Restart: 'M3 5v6h6M3 11a9 9 0 1 1 2.4 7',
  Help: 'M9 9a3 3 0 1 1 4.3 2.7Q12 12.4 12 14m0 2.9v.2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
  Settings: 'M3 8h3m5 0h10M3 16h10m5 0h3M11 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  Replay: 'M3 5v6h6M3 11a9 9 0 1 1 2.4 7M11 9l5 3-5 3Z',
  'Stop replay': 'M6 6h12v12H6Z',
  More: 'M5 12h.3m6.6 0h.3m6.5 0h.3',
};

function ToolLabel({ name }: { name: keyof typeof icons }) {
  return <>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={name === 'More' ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
    <span>{name}</span>
  </>;
}

// Short cues sit beside the game, leaving the full guide and key editor opt-in.
// Tokens in braces follow the player's current bindings, including live changes.
const cues: Record<string, string> = {
  asteroids: '{left}{right} Turn · {thrust} Thrust · {fire} Fire',
  blackjack: 'Pick a chip · Deal · Aim for 21',
  breakout: 'Drag to move · Tap or {fire} to launch',
  checkers: 'Pick a piece, then a highlighted square',
  'connect-four': 'Choose a column · Connect four',
  'flappy-bird': 'Tap or press {flap} to fly',
  frogger: 'Swipe to hop · Ride the logs',
  gomoku: 'Place stones · Line up five',
  'lane-runner': 'Swipe or {left}{right} to change lanes',
  memory: 'Flip two cards to find a pair',
  minesweeper: 'Tap to reveal · Flag suspected mines',
  pacman: 'Swipe or use arrows to turn',
  simon: 'Watch, then tap the same sequence',
  snake: 'Swipe or use arrows to steer',
  'space-invaders': '{left}{right} Move · {fire} Fire',
  tictactoe: 'Tap a square · Get three in a row',
  'tower-defense': 'Tap grass to build · Tap a tower to upgrade',
  'word-search': 'Drag from first to last letter',
};

const arrows: Record<string, string> = {
  ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→', ArrowDown: '↓',
};

const ControlCue = React.memo(function ControlCue({ id }: { id: string }) {
  const info = GAME_INSTRUCTIONS[id];
  const [keys] = useInputMapping(id, info.actions);
  return (
    <div className={styles.cue} data-game-cue>
      {(cues[id] || info.controls).split(/\{(\w+)\}/).map((part, index) => {
        if (index % 2 === 0) return part;
        const key = formatGameKey(keys[part]);
        return <kbd key={part} aria-label={key}>{arrows[key] || key}</kbd>;
      })}
    </div>
  );
});

const GameLayout: React.FC<GameLayoutProps> = ({
  gameId = 'unknown', controlHint, children, stage, lives, score, highScore, highScoreLabel = 'High',
  editor, onPauseChange, onOverlayChange, onRestart, pauseHotkeys = [], restartHotkeys = [],
  settingsPanel, isFocused = true, recorder,
}) => {
  const [showHelp, setShowHelp] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState('');
  const prefersReducedMotion = usePrefersReducedMotion();
  const helpId = gameId.replaceAll('_', '-');
  const hasHelp = Boolean(GAME_INSTRUCTIONS[helpId]);
  const canPause = Boolean(onPauseChange);
  const [showMore, setShowMore] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const morePanel = useRef<HTMLDivElement>(null);
  const overlay = showHelp || showSettings || showMore;
  const suspended = paused || overlay || !isFocused;
  const replayLabel = recorder?.replaying ? 'Stop replay' : 'Replay';

  useEffect(() => {
    if (!showMore) return;
    if (!isFocused || paused) {
      setShowMore(false);
      return;
    }
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (!moreButton.current?.contains(target) && !morePanel.current?.contains(target)) {
        setShowMore(false);
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [showMore, paused, isFocused]);
  const closeHelp = useCallback(() => setShowHelp(false), []);
  const lastFocus = useRef<HTMLElement | null>(null);
  const pauseButton = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLDivElement>(null);

  const share = async (includeScore: boolean) => {
    const url = new URL(window.location.href);
    if (url.pathname === '/') url.searchParams.set('app', helpId);
    const text = includeScore ? `I scored ${highScore} in ${gameId}!` : '';
    try {
      if (navigator.share) {
        await navigator.share({ text, url: url.href });
      } else {
        await navigator.clipboard.writeText([text, url.href].filter(Boolean).join(' '));
        setNotice('Copied to clipboard.');
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNotice('Sharing unavailable in this browser.');
    }
  };

  const snapshot = () => {
    if (!recorder?.available) return;
    try {
      const blob = new Blob([JSON.stringify(recorder.log.current, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${gameId}-inputs.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setNotice('Download unavailable in this browser.');
    }
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!canPause || !isFocused) return;
    const pause = () => setPaused(true);
    const hidden = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', pause);
    };
  }, [canPause, isFocused]);

  useEffect(() => {
    onPauseChange?.(suspended);
  }, [onPauseChange, suspended]);
  useEffect(() => {
    onOverlayChange?.(overlay);
  }, [onOverlayChange, overlay]);
  const cancelReplay = recorder?.cancel;
  useEffect(() => {
    if (suspended) cancelReplay?.();
  }, [cancelReplay, suspended]);

  const restart = () => {
    recorder?.cancel();
    recorder?.clear();
    setPaused(false);
    onRestart?.();
  };

  const resume = () => {
    setPaused(false);
    const previous = lastFocus.current;
    if (previous && previous.isConnected) previous.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!paused || !isFocused) return;
    if (viewport.current?.contains(document.activeElement)) {
      lastFocus.current = document.activeElement as HTMLElement;
    }
    pauseButton.current?.focus({ preventScroll: true });
  }, [paused, isFocused]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.repeat || !shouldHandleGameKey(event, { isFocused })) return;
      if (showMore) {
        if (event.key === 'Escape') {
          consumeGameKey(event);
          setShowMore(false);
          moreButton.current?.focus({ preventScroll: true });
        }
        return;
      }
      if (showHelp || showSettings) {
        if (event.key === 'Escape' || (event.key === '?' && showHelp)) {
          consumeGameKey(event);
          setShowHelp(false);
          setShowSettings(false);
        }
        return;
      }
      if (hasHelp && event.key === '?' && !paused) {
        consumeGameKey(event);
        setShowHelp(true);
      } else if (canPause && matchesHotkey(event, pauseHotkeys)) {
        consumeGameKey(event);
        if (paused) resume();
        else setPaused(true);
      } else if (onRestart && matchesHotkey(event, restartHotkeys)) {
        consumeGameKey(event);
        restart();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  return (
    <div
      className="relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-slate-950 text-white"
      data-reduced-motion={prefersReducedMotion}
      data-game-viewport
    >
      <div
        role="group"
        aria-label="Game controls"
        inert={paused || showHelp}
        className={styles.toolbar}
      >
        <div className={styles.tools}>
          {canPause && <button type="button" title="Pause" onClick={() => setPaused(true)}><ToolLabel name="Pause" /></button>}
          {onRestart && <button type="button" title="Restart" onClick={restart}><ToolLabel name="Restart" /></button>}
          {hasHelp && <button type="button" title="Help" onClick={() => { setShowSettings(false); setShowHelp(true); }}>
            <ToolLabel name="Help" />
          </button>}
          {settingsPanel && (
            <button type="button" title="Settings" aria-expanded={showSettings}
              onClick={() => { setShowMore(false); setShowSettings(s => !s); }}>
              <ToolLabel name="Settings" />
            </button>
          )}
          {recorder && (
            <button type="button" title={replayLabel} onClick={recorder.replaying ? recorder.cancel : recorder.replay}
              disabled={!recorder.available || showSettings}>
              <ToolLabel name={replayLabel} />
            </button>
          )}
          {controlHint
            ? <div className={styles.cue} data-game-cue>{controlHint}</div>
            : hasHelp && <ControlCue id={helpId} />}
          <div className={styles.stats}>
            {stage !== undefined && <span>Stage: {stage}</span>}
            {lives !== undefined && <span>Lives: {lives}</span>}
            {score !== undefined && <span className="text-emerald-300">Score: {score}</span>}
            {highScore !== undefined && <span className="text-cyan-200">{highScoreLabel}: {highScore}</span>}
          </div>
          <button ref={moreButton} type="button" title="More" aria-expanded={showMore}
            onClick={() => { setShowSettings(false); setShowMore(s => !s); }}>
            <ToolLabel name="More" />
          </button>
        </div>
        {showMore && (
          <div ref={morePanel} className={styles.more} onClick={event => {
            if ((event.target as HTMLElement).closest('button:enabled')) {
              setShowMore(false);
              moreButton.current?.focus({ preventScroll: true });
            }
          }}>
            {recorder && <button type="button" onClick={snapshot} disabled={!recorder.available}>Snapshot</button>}
            <button type="button" onClick={() => share(false)}>Share</button>
            {highScore !== undefined && <button type="button" onClick={() => share(true)}>Share Score</button>}
            {!prefersReducedMotion && (
              <button type="button" onClick={() => setShowStats(s => !s)} aria-pressed={showStats}>FPS</button>
            )}
          </div>
        )}
      </div>
      <div ref={viewport} inert={paused || overlay} className="relative isolate min-h-0 flex-1 overflow-auto">
        {children}
        {editor && <div className="absolute bottom-2 left-2 z-30 max-h-full max-w-full overflow-auto">{editor}</div>}
        {showStats && isFocused && !prefersReducedMotion && <PerfOverlay />}
      </div>
      {showSettings && settingsPanel && (
        <div className="absolute bottom-1 right-1 top-12 z-40 w-72 max-w-full overflow-auto rounded border border-slate-600 bg-slate-900 p-3 shadow-xl">
          <button className={buttonStyle} onClick={() => setShowSettings(false)}>Close settings</button>
          {settingsPanel}
        </div>
      )}
      {showHelp && <HelpOverlay gameId={helpId} onClose={closeHelp} />}
      {paused && !showHelp && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/75" role="dialog" aria-label="Paused" aria-modal="true">
          <button ref={pauseButton} type="button" onClick={resume} className={buttonStyle}>Resume</button>
        </div>
      )}
      {notice && <div role="status" className="absolute bottom-2 right-2 z-50 rounded bg-slate-800 p-2 text-sm">{notice}</div>}
    </div>
  );
};

export default GameLayout;
