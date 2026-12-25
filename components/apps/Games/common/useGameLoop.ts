import { useEffect, useRef } from 'react';

/**
 * Delta is in seconds. For fixed-step simulations keep the fractional remainder
 * across frames. Limit catch-up after a tab is suspended or the UI stalls.
 */
export default function useGameLoop(
  callback: (delta: number) => void,
  running = true,
  simulationHz?: number,
) {
  const cb = useRef(callback);
  cb.current = callback;

  useEffect(() => {
    if (!running) return undefined;
    let raf: number;
    let active = true;
    let last = performance.now();
    let pending = 0;
    const step = simulationHz && simulationHz > 0 && Number.isFinite(simulationHz)
      ? 1 / simulationHz : 0;
    const loop = (now: number) => {
      if (!active) return;
      const delta = Math.min(Math.max(0, now - last) / 1000, 0.1);
      last = now;
      if (step) {
        pending += delta;
        while (active && pending + 1e-10 >= step) {
          pending -= step;
          cb.current(step);
        }
      } else {
        cb.current(delta);
      }
      if (active) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      active = false;
      cancelAnimationFrame(raf);
    };
  }, [running, simulationHz]);
}
