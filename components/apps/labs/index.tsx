import React, { useState } from 'react';
import { desktopLabs, type DesktopLab } from '../../../data/desktopLabs';
import { InventoryDiff, ZoneReview } from './Compare';
import Planner from './Planner';
import Review from './Review';
import SignalChart from './SignalChart';
import { toolkit } from '../../../data/toolkit';
import s from './Lab.module.css';

export type OpenCompanion = (id: string, context?: Record<string, unknown>) => void;
function Activity({ lab, openApp }: { lab: DesktopLab; openApp?: OpenCompanion }) {
  switch (lab.kind) {
    case 'review': return <Review id={lab.id} openApp={openApp} />;
    case 'planner': return <Planner id={lab.id} openApp={openApp} />;
    case 'chart': return <SignalChart id={lab.id} />;
    case 'compare': return lab.id === 'inventory-diff' ? <InventoryDiff /> : <ZoneReview />;
  }
}

/** Each registry window owns its working state. Reset reloads only this sample. */
export default function DesktopLabApp({ labId, openApp }: { labId: string; openApp?: OpenCompanion }) {
  const [run, setRun] = useState(0);
  const lab = desktopLabs.find(entry => entry.id === labId);
  const companion = toolkit.find(t => t.topic===lab?.topic);
  if (!lab) return <p role="alert">This activity is unavailable.</p>;
  return (
    <section className={s.app} aria-label={lab.title} data-lab={lab.id}>
      <div className={s.content}>
        <header className={s.header}>
          <span className={s.icon}><img alt="" src={'/themes/Kali/desktop/' + lab.topic + '.svg'} width={30} height={30} /></span>
          <div><div className={s.eyebrow}>Lab {String(lab.topic).padStart(2, '0')} · Offline</div>
            <h1>{lab.title}</h1>
          </div>
          <button type="button" onClick={() => setRun(n => n + 1)} aria-label="Reset sample">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
              <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />
            </svg>
            Reset
          </button>
        </header>
        <p className={s.description}>{lab.description}</p>
        <Activity openApp={openApp} lab={lab} key={lab.id + run} />
        {companion && openApp && !['inbox-triage','retention-planner'].includes(lab.id) &&
          <button className={s.link} type="button" onClick={()=>openApp(companion.id)}>Open local example · {companion.title} →</button>}
        <span className="sr-only" role="status">{run > 0 && 'Sample restored.'}</span>
      </div>
    </section>
  );
}
