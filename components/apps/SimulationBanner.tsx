import React from 'react';

interface SimulationBannerProps {
  toolName: string;
  message?: string;
  className?: string;
}

const SimulationBanner: React.FC<SimulationBannerProps> = ({
  toolName,
  message = 'Deterministic demo output. No live hosts, credentials, or network calls.',
  className = '',
}) => {
  return (
    <div
      className={`mb-3 flex shrink-0 items-start gap-2.5 rounded-xl border border-[color:color-mix(in_srgb,var(--color-accent)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--kali-panel)_88%,var(--kali-overlay)_12%)] px-3 py-2 text-sm text-[color:var(--color-text)] shadow-[0_8px_24px_rgba(0,0,0,0.28)] ${className}`}
      role="status"
      aria-live="polite"
    >
      <span
        aria-hidden
        className="mt-0.5 inline-flex shrink-0 items-center justify-center rounded-md bg-sky-300/10 px-2 py-1 text-xs font-bold tracking-wide text-sky-200 ring-1 ring-inset ring-sky-300/30"
      >
        SIM
      </span>
      <div className="min-w-0 leading-snug">
        <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
          {toolName} Simulation
        </p>
        <p className="mt-0.5 text-[color:var(--kali-text-muted)]">{message}</p>
      </div>
    </div>
  );
};

export default SimulationBanner;
