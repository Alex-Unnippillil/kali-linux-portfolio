import lab from '../Simulation.module.css';
import React, { useState } from 'react';
import data from './data/handshakes.json';
import SmallArrow from '../../util-components/small_arrow';

const glossary = [
  ['Authenticator', 'The access point that checks whether the client may join. ANonce is its single-use value for this exchange.'],
  ['Supplicant', 'The client requesting access. SNonce is its single-use value. A MIC is a message integrity check.'],
  ['Group key (GTK)', 'A shared key for group messages. The pairwise key (PTK) applies to one client and the access point.'],
  ['Acknowledgement', 'A reply confirming that the client finished its part of this example exchange.'],
];

const ReaverStepper = () => {
  const { handshakes, risks, defenses } = data;
  const messages = handshakes[0]?.messages || [];
  const [current, setCurrent] = useState(0);
  const isSummary = current >= messages.length;
  const direction =
    messages[current]?.from === 'Access Point' ? 'right' : 'left';
  const logMessages = messages.slice(0, Math.min(current + 1, messages.length));

  const next = () => setCurrent((c) => Math.min(messages.length, c + 1));
  const prev = () => setCurrent((c) => Math.max(0, c - 1));
  const restart = () => setCurrent(0);

  return (
    <div
      id="reaver-stepper"
      className={`${lab.lab} ${lab.page}`}
    >
      <p className={lab.caption}>Offline walkthrough</p>
      <h1 className={lab.title}>EAPOL Handshake Explorer</h1>
      <div className="my-4 flex items-center gap-3 text-sm">
        <progress className="h-2 min-w-0 flex-1" aria-label="Lesson progress" max={messages.length + 1} value={current + 1} />
        <span aria-live="polite">{current + 1} / {messages.length + 1}</span>
      </div>

      {!isSummary && (
        <div className="relative mb-4 mt-10 h-10">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-500" />
          </div>
          <div
            key={current}
            className={`arrow absolute top-1/2 -translate-y-1/2 ${
              direction === 'right' ? 'arrow-right' : 'arrow-left'
            }`}
          >
            <SmallArrow angle={direction} />
          </div>
          <span className="absolute left-0 -top-6 text-xs">
            {messages[0].from}
          </span>
          <span className="absolute right-0 -top-6 text-xs">
            {messages[0].to}
          </span>
        </div>
      )}

      {isSummary ? (
        <div id="summary">
          <h2 className="text-xl mb-2">Risks &amp; Defenses</h2>
          <div className="mb-4">
            <h3 className="font-semibold">Risks</h3>
            <ul className="list-disc list-inside text-sm space-y-1">
              {risks.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold">Defenses</h3>
            <ul className="list-disc list-inside text-sm space-y-1">
              {defenses.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div>
          <h2 className="text-xl mb-2">
            {messages[current].step}: {messages[current].from} ➜ {messages[current].to}
          </h2>
          <p className="text-sm">{messages[current].description}</p>
          <details
            key={current}
            className="mt-2 text-sm"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.stopPropagation();
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary tabIndex={0} className="cursor-pointer font-semibold">Glossary · {glossary[current][0]}</summary>
            <p className={lab.copy}>{glossary[current][1]}</p>
          </details>
        </div>
      )}

      <div className="mt-4 min-h-20 overflow-auto rounded-xl border border-sky-400/20 bg-slate-950 p-3 font-mono text-sm leading-6 text-green-300">
        {logMessages.map((m) => (
          <div key={m.step}>
            [{m.step}] {m.from} ➜ {m.to}
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-between print:hidden">
        <button
          onClick={prev}
          disabled={current === 0}
          className="px-4 py-2 rounded border border-white/10 bg-kali-surface-muted text-kali-text transition hover:bg-kali-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          Previous
        </button>
        {isSummary ? (
          <button
            onClick={restart}
            className="px-4 py-2 rounded bg-kali-control text-slate-900 font-semibold shadow-[0_0_0_1px_rgba(255,255,255,0.12)] transition hover:bg-kali-control/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
          >
            Restart
          </button>
        ) : (
          <button
            onClick={next}
            className="px-4 py-2 rounded bg-kali-control text-slate-900 font-semibold shadow-[0_0_0_1px_rgba(255,255,255,0.12)] transition hover:bg-kali-control/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
          >
            Next
          </button>
        )}
      </div>

      <style jsx>{`
        .arrow {
          width: 1rem;
          height: 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .arrow-right {
          animation: move-right 1s forwards;
        }
        .arrow-left {
          animation: move-left 1s forwards;
        }
        @keyframes move-right {
          from {
            left: 0;
          }
          to {
            left: calc(100% - 1rem);
          }
        }
        @keyframes move-left {
          from {
            left: calc(100% - 1rem);
          }
          to {
            left: 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .arrow-right { animation: none; right: 0; }
          .arrow-left { animation: none; left: 0; }
        }
        @media print {
          #reaver-stepper {
            background: white;
            color: black;
          }
        }
      `}</style>
    </div>
  );
};

export default ReaverStepper;
