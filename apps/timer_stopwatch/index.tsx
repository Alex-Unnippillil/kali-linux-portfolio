'use client';
import { downloadReport } from '../../components/apps/toolkit/downloadReport';
import { useEffect, useState, type CSSProperties } from 'react';

function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
}

function formatSplit(ms: number) {
  return formatTime(Math.floor(ms / 1000)) + '.' + String(Math.floor(ms / 10) % 100).padStart(2, '0');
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
    lap: () => started === null ? elapsed : Math.max(0, Date.now() - started),
    paused: !running && elapsed > 0 && (duration === null || elapsed < duration),
  };
}

export default function TimerStopwatch() {
  const [mode, setMode] = useState<'timer' | 'stopwatch'>('timer');
  const [minutes, setMinutes] = useState('0');
  const [seconds, setSeconds] = useState('30');
  const [laps, setLaps] = useState<number[]>([]);
  const [exportError, setExportError] = useState(false);
  const exportLaps = () => {
    const rows = laps.map((time, i) =>
      [i + 1, formatSplit(time), formatSplit(time - (laps[i - 1] ?? 0))].join(','));
    try {
      downloadReport('stopwatch-laps.csv', ['Lap,Cumulative,Split', ...rows].join('\r\n'), 'text/csv');
      setExportError(false);
    } catch {
      setExportError(true);
    }
  };
  const valid = /^\d{1,4}$/.test(minutes) && /^\d{1,2}$/.test(seconds) && Number(seconds) < 60
    && Number(minutes) + Number(seconds) > 0;
  const duration = valid ? Number(minutes) * 60 + Number(seconds) : 0;
  const timer = useClock(duration * 1000);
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
    'flex flex-col gap-4 rounded-2xl border border-[color:color-mix(in_srgb,var(--kali-panel-border)_65%,transparent_35%)] bg-[color:color-mix(in_srgb,var(--kali-panel)_92%,transparent_8%)] p-4 shadow-inner backdrop-blur-sm';
  const inputWrapperStyles =
    'flex flex-wrap items-end justify-center gap-3 text-slate-200';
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
      className="flex h-full flex-col gap-3 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-lg overflow-auto bg-slate-950 p-3 text-slate-100 [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-50"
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

      {timer.finished && <p role="status" className="rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-3 text-center font-semibold text-emerald-200">Time is up!</p>}
      <div
        id="timerControls"
        role="tabpanel"
        className={`${panelWrapperStyles} tab-panel`}
        hidden={mode !== 'timer'}
        aria-labelledby="modeTimer"
        style={{ display: mode === 'timer' ? 'flex' : 'none' }}
      >
        <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Quick timers">
          {[1, 5, 10, 25].map(value => (
            <button key={value} type="button" disabled={timer.running} className={secondaryActionButton}
              onClick={() => { timer.reset(); setMinutes(String(value)); setSeconds('0'); }}>
              {value} min
            </button>
          ))}
        </div>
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
        {valid && <div className="h-1.5 overflow-hidden rounded-full bg-slate-700" aria-hidden="true">
          <div className="h-full bg-sky-300 motion-safe:transition-[width]" style={{ width: (100 * timer.seconds / duration) + '%' }} />
        </div>}

        <div className="flex flex-wrap justify-center gap-2">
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

        <div className="flex flex-wrap justify-center gap-2">
          <button id="startWatch" type="button" className={primaryActionButton} disabled={watch.running} onClick={watch.start}>
            {watch.paused ? 'Resume' : 'Start'}
          </button>
          <button id="stopWatch" disabled={!watch.running} onClick={watch.stop} type="button" className={dangerActionButton}>
            Stop
          </button>
          <button id="resetWatch" onClick={() => { watch.reset(); setLaps([]); setExportError(false); }} type="button" className={secondaryActionButton}>
            Reset
          </button>
          <button id="lapWatch" disabled={!watch.running} onClick={() => {
            const lap = watch.lap();
            setLaps((prev) => [...prev, lap]);
          }} type="button" className={accentActionButton}>
            Lap
          </button>
        </div>

        <button type="button" disabled={!laps.length} className={secondaryActionButton} onClick={exportLaps}>
          Export laps CSV
        </button>
        {exportError && <p role="alert">Could not download the laps. Try again in a browser that supports downloads.</p>}
        <ul
          id="laps"
          className="max-h-48 space-y-2 overflow-y-auto pr-1 text-sm text-[color:var(--kali-terminal)] [&>li]:rounded-xl [&>li]:border [&>li]:border-[color:color-mix(in_srgb,var(--kali-panel-border)_55%,transparent_45%)] [&>li]:bg-[color:color-mix(in_srgb,var(--kali-panel)_86%,transparent_14%)] [&>li]:px-4 [&>li]:py-2 [&>li]:font-mono"
        >
          {laps.map((time, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2">
              <span><span>Lap {i + 1}: {formatTime(Math.floor(time / 1000))}</span>{formatSplit(time).slice(-3)}</span>
              <span className="text-sky-200">+{formatSplit(time - (laps[i - 1] ?? 0))}</span>
            </li>
          )).reverse()}
        </ul>
      </div>
    </div>
  );
}

