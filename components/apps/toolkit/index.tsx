import React, { useState } from 'react';
import { toolkit } from '../../../data/toolkit';
import AnalysisTools from './AnalysisTools';
import ReviewTools from './ReviewTools';
import { LogTimeline, ChecksumManifest } from './EvidenceTools';
import { CaseNotes, FileSignature, TextFormats } from './FieldTools';
import s from './Toolkit.module.css';
import type { Retention } from './toolTime';

const fieldTools = new Map([
  ['log-timeline', LogTimeline], ['checksum-manifest', ChecksumManifest],
  ['file-signature', FileSignature], ['case-notes', CaseNotes], ['text-formats', TextFormats],
]);

/** Every window keeps its own local inputs and resets independently. */
type ToolProps = { labId: string; retention?: Retention; inboxExample?: string; handoff?: number };

export default function Toolkit({ labId, retention, inboxExample, handoff }: ToolProps) {
  const [revision, reset] = useState(0);
  const tool = toolkit.find(entry => entry.id === labId);
  if (!tool) return <p role="alert">This tool is unavailable.</p>;
  const View = fieldTools.get(tool.id) ?? (tool.topic <= 8 ? ReviewTools : AnalysisTools);
  return (
    <section className={s.app} data-tool={tool.id} aria-label={tool.title}>
      <div className={s.content}>
        <header className={s.header}>
          <img src={'/themes/Kali/tools/' + tool.id + '.svg'} alt="" width={48} height={48} />
          <div>
            <div className={s.eyebrow}>Category {String(tool.topic).padStart(2, '0')} · Local only</div>
            <h1>{tool.title}</h1>
          </div>
          {tool.id !== 'case-notes' && <button type="button" onClick={() => reset(value => value + 1)}
            aria-label={'Reset ' + tool.title} title="Restore the initial inputs">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />
            </svg>
            Reset
          </button>}
        </header>
        <p className={s.description}>{tool.description}</p>
        <View key={[tool.id, revision, handoff].join('-')} id={tool.id} retention={retention} inboxExample={inboxExample} />
        <span className="sr-only" role="status">{revision > 0 && 'Initial inputs restored.'}</span>
      </div>
    </section>
  );
}
