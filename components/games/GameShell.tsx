"use client";

import React, { useState, useCallback, ReactNode, useRef, useEffect } from 'react';
import useOrientationGuard from '../../hooks/useOrientationGuard';
import useGameInput from '../../hooks/useGameInput';
import usePersistentState from '../../hooks/usePersistentState';
import { exportGameSettings, importGameSettings } from '../../utils/gameSettings';

interface GameShellProps {
  game: string;
  children: ReactNode;
  controls?: ReactNode;
  settings?: ReactNode;
  onPause?: () => void;
  onResume?: () => void;
  isFocused?: boolean;
  preferences?: Record<string, unknown>;
  applyPreferences?: (values: Record<string, unknown>) => boolean;
  onSpeedChange?: (speed: number) => void;
  onMuteChange?: (muted: boolean) => void;
  muteTarget?: string;
  speedLabel?: string;
}

const speeds = [0.5, 1, 1.5, 2];
const validSpeed = (value: unknown): value is number => typeof value === 'number' && speeds.includes(value);
const buttonClass = 'rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 font-medium text-slate-100 hover:border-cyan-300 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';

/**
 * Generic shell for browser games. Exposes slots for the game content,
 * virtual controls and a settings panel. Handles pause/resume logic and
 * reacts to device orientation changes.
 */
export default function GameShell({
  game,
  children,
  controls = null,
  settings = null,
  onPause = () => {},
  onResume = () => {},
  isFocused = true,
  preferences,
  applyPreferences,
  onSpeedChange,
  onMuteChange,
  muteTarget = '',
  speedLabel = 'Speed',
}: GameShellProps) {
  useOrientationGuard();

  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [speed, setSpeed] = usePersistentState('game-speed', 1, validSpeed);
  const [muted, setMuted] = usePersistentState('game-muted', false, (v): v is boolean => typeof v === 'boolean');
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const readId = useRef(0);
  useEffect(() => () => { readId.current++; }, []);
  useEffect(() => { onSpeedChange?.(speed); }, [speed, onSpeedChange]);
  useEffect(() => { onMuteChange?.(muted); }, [muted, onMuteChange]);

  const pause = useCallback(() => {
    setPaused(true);
    onPause();
  }, [onPause]);

  const resume = useCallback(() => {
    setPaused(false);
    onResume();
  }, [onResume]);

  const toggleSettings = () => setShowSettings((s: boolean) => !s);
  const toggleMute = () => setMuted((m: boolean) => !m);

  const handleInput = ({ action, type }: { action: string; type: string }) => {
    if (action === 'pause' && type === 'keydown') {
      paused ? resume() : pause();
    }
  };

  useGameInput({ onInput: handleInput, game, isFocused, actions: ['pause'] });

  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    try {
      const data = preferences
        ? JSON.stringify({ game, version: 1, speed, muted, preferences })
        : exportGameSettings(game);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${game}-settings.json`;
        a.click();
        setFeedback(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      setFeedback({ error: true, message: 'Unable to export settings. Check browser downloads.' });
    }
  };

  const handleImport = async (file: File) => {
    const request = ++readId.current;
    try {
      const text = await file.text();
      if (request !== readId.current) return;
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
      if (applyPreferences) {
        if (data.game !== game || data.version !== 1 || !validSpeed(data.speed)
          || typeof data.muted !== 'boolean' || !data.preferences
          || !applyPreferences(data.preferences)) throw new Error();
        setMuted(data.muted);
        setSpeed(data.speed);
      } else {
        importGameSettings(game, text);
      }
      setFeedback({ error: false, message: 'Settings imported.' });
    } catch {
      if (request === readId.current) {
        setFeedback({ error: true, message: `Could not load settings. Choose a valid ${game} settings file.` });
      }
    }
  };

  return (
    <div className={`game-shell flex h-full flex-col [color-scheme:dark]${paused ? ' paused' : ''}${muted ? ' muted' : ''}`}
         data-speed={speed}>
      <div role="group" aria-label="Game controls" className="flex flex-wrap items-center gap-2 border-b border-slate-700 bg-slate-950/90 p-2 text-sm text-slate-200">
        <button className={buttonClass} onClick={paused ? resume : pause}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button className={buttonClass} onClick={toggleMute} aria-pressed={muted}>
          {muted ? 'Unmute' : 'Mute'}{muteTarget && ' ' + muteTarget}
        </button>
        <label className="flex items-center gap-1.5">
          {speedLabel}
          <select className={buttonClass} value={speed} onChange={e => setSpeed(Number(e.target.value))}>
            {speeds.map(value => <option key={value} value={value}>{value}x</option>)}
          </select>
        </label>
        {settings && (
          <button className={buttonClass} onClick={toggleSettings} aria-expanded={showSettings}>
            Settings
          </button>
        )}
        <button className={buttonClass} onClick={handleExport} aria-label="Export Settings">Export</button>
        <button className={buttonClass} onClick={() => fileRef.current?.click()} aria-label="Import Settings">Import</button>
      </div>
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'} className="bg-slate-900 px-3 py-2 text-sm text-slate-100">
          {feedback.message}
        </p>
      )}
      {showSettings && settings && <div className="game-settings p-2">{settings}</div>}
      {/* Size the play area after the toolbar wraps. The GameLayout viewport owns scrolling. */}
      <div className="min-h-0 flex-1 [container-type:size]">
        <div className="game-content">{children}</div>
        {controls && <div className="game-controls">{controls}</div>}
      </div>
      <input
        type="file"
        accept="application/json"
        ref={fileRef}
        aria-label="Import settings file"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files && e.target.files[0];
          if (file) handleImport(file);
          if (e.target) e.target.value = '';
        }}
      />
    </div>
  );
}
