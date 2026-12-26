"use client";

import { useEffect, useState } from "react";
import usePrefersReducedMotion from "../../hooks/usePrefersReducedMotion";

const POINTS = 56;
const SAMPLE_MS = 1000;

/** Browser timer delay only. Suspend sampling on hidden tabs and for reduced motion. */
export default function PerformanceGraph() {
  const reduced = usePrefersReducedMotion();
  const [samples, setSamples] = useState<number[]>(() => Array(POINTS).fill(0));
  useEffect(() => {
    const viewport = window.matchMedia?.("(min-width: 1120px)");
    if (reduced || !viewport) return;
    let timer: number | undefined;
    function schedule() {
      window.clearInterval(timer);
      if (document.hidden || !viewport?.matches) return;
      let previous = performance.now();
      timer = window.setInterval(() => {
        const now = performance.now();
        const lag = Math.max(0, now - previous - SAMPLE_MS);
        previous = now;
        const height = Math.min(26, Math.round(lag / 4));
        setSamples(old => !height && !old.some(Boolean) ? old : [...old.slice(1), height]);
      }, SAMPLE_MS);
    }
    schedule();
    viewport.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearInterval(timer);
      viewport.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [reduced]);

  return (
    <svg width="110" height="32" viewBox="0 0 110 32" aria-hidden="true">
      <polyline points={samples.map((value, i) => `${i * 2},${31 - value}`).join(" ")}
        fill="none" stroke="#34a6ff" strokeWidth="2" />
    </svg>
  );
}
