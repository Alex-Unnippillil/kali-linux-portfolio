'use client';
import { useEffect, useState, type CSSProperties } from 'react';

function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

// Schedule display changes at whole-second boundaries. The stored duration
// stays in milliseconds for accurate pause/resume, even after a throttled tab.
function useClock(duration: number | null) {
  const [started, setStarted] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [now, setNow] = useState(0);
  const running = started !== null;
  const total = running ? Math.max(0, now - started) : elapsed;
  const seconds = duration === null
    ? Math.floor(total / 1000)
    : Math.ceil(Math.max(0, duration - total) / 1000);

  useEffect(() => {
    if (started === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      const delta = time - started;
      if (duration !== null && delta >= duration) {
        setElapsed(duration);
        setStarted(null);
        return;
      }
      setNow(time);
      timer = setTimeout(tick, 1000 - (delta % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, [started, duration]);

  return {
    seconds,
    running,
    finished: duration !== null && duration > 0 && !running && elapsed >= duration,
    start() {
      const time = Date.now();
      setNow(time);
      setStarted(time - (duration !== null && elapsed >= duration ? 0 : elapsed));
    },
    stop() {
      if (started === null) return;
      setElapsed(Math.max(0, Date.now() - started));
      setStarted(null);
    },
    reset() {
      setStarted(null);
      setElapsed(0);
    },
    lap: () => Math.floor((started === null ? elapsed : Math.max(0, Date.now() - started)) / 1000),
    paused: !running && elapsed > 0 && (duration === null || elapsed < duration),
  };
}

export default function TimerStopwatch() {
  const [mode, setMode] = useState<'timer' | 'stopwatch'>('timer');
  const [minutes, setMinutes] = useState('0');
  const [seconds, setSeconds] = useState('30');
  const [laps, setLaps] = useState<number[]>([]);
  const valid = /^\d{1,4}$/.test(minutes) && /^\d{1,2}$/.test(seconds) && Number(seconds) < 60
    && Number(minutes) + Number(seconds) > 0;
  const timer = useClock(valid ? (Number(minutes) * 60 + Number(seconds)) * 1000 : 0);
  const watch = useClock(null);

  useEffect(() => {
    if (!timer.finished || typeof AudioContext === 'undefined') return;
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const tone = context.createOscillator();
      const gain = context.createGain();
      gain.gain.value = 0.12;
      tone.connect(gain).connect(context.destination);
      tone.start();
      tone.stop(context.currentTime + 0.5);
    } catch {
      // The visible completion notice also works without browser audio.
    }
    const close = () => {
      if (context && context.state !== 'closed') void context.close().catch(() => {});
      context = undefined;
    };
    const timeout = setTimeout(close, 600);
    return () => { clearTimeout(timeout); close(); };
  }, [timer.finished]);

  const terminalThemeVars = {
    '--kali-terminal': 'var(--color-terminal)',
  } as CSSProperties;

  const tabButtonBase =
    'flex-1 rounded-xl px-4 py-2 text-sm font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus';
  const tabInactiveStyles =
    'bg-[color:color-mix(in_srgb,var(--color-accent)_14%,transparent)] text-[color:color-mix(in_srgb,var(--color-accent)_78%,white_22%)] hover:bg-[color:color-mix(in_srgb,var(--color-accent)_22%,transparent)] hover:text-[color:var(--color-accent)]';
  const tabActiveStyles =
    'bg-kali-accent text-kali-dark shadow-lg shadow-[0_8px_24px_rgba(15,118,110,0.25)]';

  const panelWrapperStyles =
    'flex flex-col gap-6 rounded-2xl border border-[color:color-mix(in_srgb,var(--kali-panel-border)_65%,transparent_35%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_92%,transparent_8%)] p-6 shadow-inner backdrop-blur-sm';
  const inputWrapperStyles =
    'flex flex-wrap items-end justify-center gap-4 text-slate-200 sm:justify-start';
  const inputLabelStyles =
    'flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-slate-400';
  const inputStyles =
    'w-20 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-center text-lg font-semibold text-slate-100 shadow-inner shadow-black/40 focus:border-kali-primary focus:outline-none focus:ring-2 focus:ring-kali-primary/50';

  const primaryActionButton =
    'rounded-xl border border-kali-primary/40 bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-kali-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus';
  const dangerActionButton =
    'rounded-xl border border-red-500/40 bg-red-500/90 px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-red-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus';
  const secondaryActionButton =
    'rounded-xl border border-white/10 bg-white/10 px-4 py-2 text-sm font-semibold text-slate-200 shadow-md transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus';
  const accentActionButton =
    'rounded-xl border border-kali-accent/40 bg-kali-accent/90 px-4 py-2 text-sm font-semibold text-slate-900 shadow-md transition hover:bg-kali-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus';

  return (
    <div
      className="mx-auto flex h-full max-w-xl flex-col gap-4 overflow-auto bg-slate-950 p-3 text-slate-100 [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-50"
      style={terminalThemeVars}
    >
      <div
        role="tablist"
        aria-label="Timer or stopwatch modes"
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const selectWatch = event.key === 'End' || (event.key !== 'Home' && mode === 'timer');
          setMode(selectWatch ? 'stopwatch' : 'timer');
          event.currentTarget.querySelectorAll('button')[selectWatch ? 1 : 0]?.focus();
        }}
        className="flex rounded-2xl border border-[color:color-mix(in_srgb,var(--kali-panel-border)_60%,transparent_40%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,transparent_12%)] p-1 backdrop-blur"
      >
        <button
          id="modeTimer"
          role="tab"
          type="button"
          className={`${tabButtonBase} ${
            mode === 'timer' ? tabActiveStyles : tabInactiveStyles
          }`}
          aria-selected={mode === 'timer'}
          tabIndex={mode === 'timer' ? 0 : -1}
          aria-controls="timerControls"
          onClick={() => setMode('timer')}
        >
          Timer
        </button>
        <button
          id="modeStopwatch"
          role="tab"
          type="button"
          className={`${tabButtonBase} ${
            mode === 'stopwatch' ? tabActiveStyles : tabInactiveStyles
          }`}
          aria-selected={mode === 'stopwatch'}
          tabIndex={mode === 'stopwatch' ? 0 : -1}
          aria-controls="stopwatchControls"
          onClick={() => setMode('stopwatch')}
        >
          Stopwatch
        </button>
      </div>

      <div
        id="timerControls"
        role="tabpanel"
        className={`${panelWrapperStyles} tab-panel`}
        hidden={mode !== 'timer'}
        aria-labelledby="modeTimer"
        style={{ display: mode === 'timer' ? 'flex' : 'none' }}
      >
        <div className={inputWrapperStyles}>
          <label className={inputLabelStyles} htmlFor="minutes">
            Minutes
            <input
              type="number"
              id="minutes"
              min="0"
              max="9999"
              value={minutes}
              disabled={timer.running}
              onChange={(event) => { timer.reset(); setMinutes(event.target.value); }}
              className={inputStyles}
              aria-label="Minutes"
            />
          </label>
          <span
            aria-hidden="true"
            className="pb-2 text-3xl font-semibold leading-none text-[color:var(--kali-terminal)]"
          >
            :
          </span>
          <label className={inputLabelStyles} htmlFor="seconds">
            Seconds
            <input
              type="number"
              id="seconds"
              min="0"
              max="59"
              value={seconds}
              disabled={timer.running}
              onChange={(event) => { timer.reset(); setSeconds(event.target.value); }}
              className={inputStyles}
              aria-label="Seconds"
            />
          </label>
        </div>

        <div
          className="display rounded-2xl border border-[color:color-mix(in_srgb,var(--kali-panel-border)_60%,transparent_40%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_90%,transparent_10%)] px-2 py-4 text-center text-4xl tabular-nums font-mono font-semibold tracking-tight text-[color:var(--kali-terminal)] shadow-lg"
          id="timerDisplay"
          role="timer"
        >
          {valid ? formatTime(timer.seconds) : '--:--'}
        </div>
        {!valid && <p role="alert">Enter 0–9999 minutes and 0–59 seconds, at least one second in total.</p>}
        {timer.finished && <p role="status">Time is up!</p>}

        <div className="flex flex-wrap gap-3">
          <button id="startTimer" type="button" className={primaryActionButton} disabled={!valid || timer.running} onClick={timer.start}>
            {timer.paused ? 'Resume' : 'Start'}
          </button>
          <button id="stopTimer" disabled={!timer.running} onClick={timer.stop} type="button" className={dangerActionButton}>
            Stop
          </button>
          <button id="resetTimer" onClick={timer.reset} type="button" className={secondaryActionButton}>
            Reset
          </button>
        </div>
      </div>

      <div
        id="stopwatchControls"
        role="tabpanel"
        className={`${panelWrapperStyles} tab-panel`}
        hidden={mode !== 'stopwatch'}
        aria-labelledby="modeStopwatch"
        style={{ display: mode === 'stopwatch' ? 'flex' : 'none' }}
      >
        <div
          className="display rounded-2xl border border-[color:color-mix(in_srgb,var(--kali-panel-border)_60%,transparent_40%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_90%,transparent_10%)] px-2 py-4 text-center text-4xl tabular-nums font-mono font-semibold tracking-tight text-[color:var(--kali-terminal)] shadow-lg"
          id="stopwatchDisplay"
          role="timer"
        >
          {formatTime(watch.seconds)}
        </div>

        <div className="flex flex-wrap gap-3">
          <button id="startWatch" type="button" className={primaryActionButton} disabled={watch.running} onClick={watch.start}>
            {watch.paused ? 'Resume' : 'Start'}
          </button>
          <button id="stopWatch" disabled={!watch.running} onClick={watch.stop} type="button" className={dangerActionButton}>
            Stop
          </button>
          <button id="resetWatch" onClick={() => { watch.reset(); setLaps([]); }} type="button" className={secondaryActionButton}>
            Reset
          </button>
          <button id="lapWatch" disabled={!watch.running} onClick={() => {
            const lap = watch.lap();
            setLaps((prev) => [...prev, lap]);
          }} type="button" className={accentActionButton}>
            Lap
          </button>
        </div>

        <ul
          id="laps"
          className="mt-6 max-h-48 space-y-2 overflow-y-auto pr-1 text-sm text-[color:var(--kali-terminal)] [&>li]:rounded-xl [&>li]:border [&>li]:border-[color:color-mix(in_srgb,var(--kali-panel-border)_55%,transparent_45%)] [&>li]:bg-[color:color-mix(in_srgb,var(--kali-panel)_86%,transparent_14%)] [&>li]:px-4 [&>li]:py-2 [&>li]:font-mono"
        >
          {laps.map((time, i) => <li key={i}>Lap {i + 1}: {formatTime(time)}</li>)}
        </ul>
      </div>
    </div>
  );
}

