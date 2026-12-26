import React, { useCallback, useEffect, useRef, useState } from 'react';

// Number of samples to keep in the timeline
const MAX_POINTS = 60;

const ResourceMonitor = ({ windowMeta }) => {
  const cpuCanvas = useRef(null);
  const memCanvas = useRef(null);
  const fpsCanvas = useRef(null);
  const netCanvas = useRef(null);
  const [hidden, setHidden] = useState(false);

  const dataRef = useRef({ cpu: [], mem: [], fps: [], net: [] });
  const displayRef = useRef({ cpu: [], mem: [], fps: [], net: [] });
  const animRef = useRef();
  const lastDrawRef = useRef(0);
  const THROTTLE_MS = 1000;

  const [paused, setPaused] = useState(false);
  const suspended = paused || hidden || windowMeta?.isMinimized;
  const [stress, setStress] = useState(false);
  const [recent, setRecent] = useState([]);
  const readings = recent[0] || {};
  const formatReading = (value, unit) => Number.isFinite(value) ? value.toFixed(1) + ' ' + unit : 'Unavailable';
  const [themeTokens, setThemeTokens] = useState(() => ({
    cpu: '#0f94d2',
    mem: '#45ff9a',
    fps: '#38bdf8',
    net: '#f59e0b',
  }));

  const stressWindows = useRef([]);
  const stressEls = useRef([]);
  const containerRef = useRef(null);

  useEffect(() => () => cancelAnimationFrame(animRef.current), []);

  const pushSample = (key, value) => {
    const arr = dataRef.current[key];
    arr.push(value);
    if (arr.length > MAX_POINTS) arr.shift();
  };

  const drawCharts = useCallback(
    (dataset = dataRef.current) => {
      drawChart(cpuCanvas.current, dataset.cpu, themeTokens.cpu, 100);
      drawChart(memCanvas.current, dataset.mem, themeTokens.mem, 100);
      drawChart(fpsCanvas.current, dataset.fps, themeTokens.fps, 250);
      drawChart(netCanvas.current, dataset.net, themeTokens.net, 100);
    },
    [themeTokens],
  );

  const animateCharts = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      drawCharts();
      displayRef.current = Object.fromEntries(Object.entries(dataRef.current).map(([key, values]) => [key, values.slice()]));
      return;
    }
    const from = { ...displayRef.current };
    const to = Object.fromEntries(Object.entries(dataRef.current).map(([k, v]) => [k, v.slice()]));
    const start = performance.now();
    const duration = 300;

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const interpolated = {};
      ['cpu', 'mem', 'fps', 'net'].forEach((key) => {
        const fromArr = from[key];
        const toArr = to[key];
        interpolated[key] = toArr.map((v, i) => {
          const a = fromArr[i] ?? fromArr[fromArr.length - 1] ?? 0;
          return a + (v - a) * t;
        });
      });
      drawCharts(interpolated);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        displayRef.current = to;
      }
    };

    cancelAnimationFrame(animRef.current);
    animRef.current = requestAnimationFrame(step);
  }, [drawCharts]);

  const scheduleDraw = useCallback(() => {
    const now = performance.now();
    if (now - lastDrawRef.current >= THROTTLE_MS) {
      lastDrawRef.current = now;
      animateCharts();
    }
  }, [animateCharts]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const style = getComputedStyle(document.documentElement);
    setThemeTokens((prev) => ({
      cpu: style.getPropertyValue('--color-accent')?.trim() || prev.cpu,
      mem: style.getPropertyValue('--kali-terminal-green')?.trim() || prev.mem,
      fps: style.getPropertyValue('--color-info')?.trim() || prev.fps,
      net: style.getPropertyValue('--color-warning')?.trim() || prev.net,
    }));
  }, []);

  useEffect(() => {
    drawCharts();
  }, [drawCharts, suspended]);

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (suspended) {
      cancelAnimationFrame(animRef.current);
      return;
    }
    let raf;
    let lastSample = performance.now();
    let frames = 0;
    let bytes = 0;
    // Measure actual resource transfers without downloading a synthetic
    // payload in the background. Cross-origin timings may be redacted.
    const observer = typeof PerformanceObserver !== 'undefined' &&
      PerformanceObserver.supportedEntryTypes?.includes('resource')
      ? new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) bytes += entry.transferSize || 0;
      }) : null;
    observer?.observe({ entryTypes: ['resource'] });
    const sample = (now) => {
      frames++;
      const elapsed = now - lastSample;
      if (elapsed >= 1000) {
        const rate = frames * 1000 / elapsed;
        const heap = performance.memory;
        const values = {
          cpu: Math.max(0, (1 - rate / 60) * 100),
          mem: heap?.totalJSHeapSize > 0 ? heap.usedJSHeapSize / heap.totalJSHeapSize * 100 : null,
          fps: rate,
          net: observer ? bytes * 8 / elapsed / 1000 : null,
        };
        Object.entries(values).forEach(([key, value]) => {
          if (Number.isFinite(value)) pushSample(key, value);
        });
        const reading = { ...values, time: new Date().toLocaleTimeString(), id: now };
        setRecent(previous => [reading, ...previous.slice(0, MAX_POINTS - 1)]);
        scheduleDraw();
        lastSample = now;
        frames = 0;
        bytes = 0;
      }
      raf = requestAnimationFrame(sample);
    };
    raf = requestAnimationFrame(sample);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [suspended, scheduleDraw]);

  useEffect(() => {
    if (!stress || suspended) return;
    let raf;
    let previous = performance.now();
    const animate = (now) => {
      const dt = Math.min(0.05, Math.max(0, now - previous) / 1000);
      previous = now;
      const rect = containerRef.current.getBoundingClientRect();
      const maxX = Math.max(0, rect.width - 32);
      const maxY = Math.max(0, rect.height - 24);
      stressWindows.current.forEach((w, i) => {
        w.x = Math.min(maxX, Math.max(0, w.x + w.vx * dt));
        w.y = Math.min(maxY, Math.max(0, w.y + w.vy * dt));
        if (w.x === 0 || w.x === maxX) w.vx *= -1;
        if (w.y === 0 || w.y === maxY) w.vy *= -1;
        const el = stressEls.current[i];
        if (el) el.style.transform = `translate(${w.x}px, ${w.y}px)`;
      });
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [stress, suspended]);

  const togglePause = () => setPaused((p) => !p);
  const toggleStress = () => {
    const { width, height } = containerRef.current.getBoundingClientRect();
    stressWindows.current = stress ? [] : Array.from({ length: 40 }, () => ({
      x: Math.random() * Math.max(0, width - 32),
      y: Math.random() * Math.max(0, height - 24),
      vx: (Math.random() - 0.5) * 240,
      vy: (Math.random() - 0.5) * 240,
    }));
    setStress(!stress);
  };

  const metrics = [
    ['cpu', 'Frame loss chart', 'Loss vs 60 Hz', '%', cpuCanvas],
    ['mem', 'JavaScript heap chart', 'JS heap used', '%', memCanvas],
    ['fps', 'FPS chart', 'Frame rate', 'FPS', fpsCanvas],
    ['net', 'Page traffic chart', 'Page traffic', 'Mbps', netCanvas],
  ];
  return (
    <div
      ref={containerRef}
      className="relative h-full w-full flex flex-col bg-[color:var(--kali-panel)] text-white font-ubuntu overflow-hidden"
    >
      <div className="p-3 flex flex-wrap gap-2 items-center border-b border-white/10">
        <button
          onClick={togglePause}
          className="px-3 py-1.5 rounded border border-[color:var(--kali-panel-border)] bg-kali-control text-kali-inverse font-semibold transition-colors hover:bg-kali-control/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-control focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-bg)]"
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          onClick={toggleStress}
          className="px-3 py-1.5 rounded border border-[color:var(--kali-panel-border)] bg-kali-control text-kali-inverse font-semibold transition-colors hover:bg-kali-control/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kali-control focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-bg)]"
        >
          {stress ? 'Stop Stress' : 'Stress Test'}
        </button>
        <span role="status" className="ml-auto text-sm text-slate-200">{suspended ? 'Paused' : 'Live'} · Last 60 samples</span>
      </div>
      <div className="grid min-h-0 flex-1 items-center gap-3 overflow-auto p-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))' }}>
        <details className="col-span-full min-w-0 rounded-xl border border-white/10 bg-slate-950/50 p-3 text-sm">
          <summary tabIndex={0} className="cursor-pointer font-semibold">Recent measurements</summary>
          <div role="region" aria-label="Measurement history" tabIndex={0} className="mt-2 max-h-48 overflow-auto">
            <table aria-label="Recent browser measurements" className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-slate-900 text-slate-200">
                <tr>
                  <th scope="col" className="p-2">Time</th>
                  {metrics.map(([key, , title]) => <th scope="col" key={key} className="p-2">{title}</th>)}
                </tr>
              </thead>
              <tbody>
                {!recent.length && <tr><td colSpan={5} className="p-2">Waiting for a sample.</td></tr>}
                {recent.map(sample => (
                  <tr key={sample.id} className="border-t border-white/10">
                    <th scope="row" className="whitespace-nowrap p-2 font-normal">{sample.time}</th>
                    {metrics.map(([key, , , unit]) => (
                      <td key={key} className="whitespace-nowrap p-2">{formatReading(sample[key], unit)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        {metrics.map(([key, label, title, unit, canvas]) => (
          <figure key={key} className="w-full max-w-[420px] mx-auto rounded-xl border border-white/10 bg-slate-950/50 p-3">
            <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-1 text-sm text-slate-200">
              {title}
              <strong className="tabular-nums" style={{ color: themeTokens[key] }}>
                {recent.length ? formatReading(readings[key], unit) : 'Sampling…'}
              </strong>
            </figcaption>
            <canvas ref={canvas} width={600} height={180} role="img" aria-label={label} className="w-full" />
          </figure>
        ))}
      </div>
      {stressWindows.current.map((_, i) => (
        <div
          key={i}
          ref={(el) => {
            stressEls.current[i] = el;
          }}
          className="absolute h-6 w-8 rounded-sm border border-[color:color-mix(in_srgb,var(--kali-control)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--kali-control)_24%,transparent)] shadow-[0_0_10px_rgba(15,148,210,0.35)] pointer-events-none"
        />
      ))}
    </div>
  );
};

function drawChart(canvas, values, strokeColor, maxVal) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const scale = Math.max(maxVal, ...values);
  ctx.strokeStyle = 'rgba(148,163,184,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const y of [2, h / 3, 2 * h / 3, h - 2]) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = (i / (values.length - 1 || 1)) * w;
    const y = h - 2 - (v / scale) * (h - 4);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

export default ResourceMonitor;

export const displayResourceMonitor = (addFolder, openApp) => (
  <ResourceMonitor addFolder={addFolder} openApp={openApp} />
);
