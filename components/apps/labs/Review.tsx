import React, { useState } from 'react';
import { reviewExamples, type ReviewExample } from '../../../data/reviewExamples';
import s from './Lab.module.css';

import type { OpenCompanion } from './index';

function StartupChanges() {
  const baseline=['Reminder','Display Profiles','Keyboard'];
  const [observed, setObserved]=useState(['Reminder','Keyboard','Print Notifier']);
  const added=observed.filter(name=>!baseline.includes(name));
  const removed=baseline.filter(name=>!observed.includes(name));
  return <details className={s.diff}><summary>Compare two sign-in inventories</summary>
    <p>Approved · {baseline.join(', ')}</p>
    <p>Select the entries observed at sign-in.</p>
    {[...baseline,'Print Notifier'].map(name=><label className={s.check} key={name}>
      <input aria-label={name} type="checkbox" checked={observed.includes(name)} onChange={e=>setObserved(e.target.checked?[...observed,name]:observed.filter(n=>n!==name))}/>
      {name}
    </label>)}
    <p role="status">{baseline.length-removed.length} unchanged · {added.length} added · {removed.length} removed</p>
  </details>;
}

function Handoffs() {
  const [received, setReceived] = useState('09:10');
  const [released, setReleased] = useState('09:25');
  const gap = !received || !released ? 'Enter both times.' :
    received < '09:10' ? 'First gap at receipt. It precedes the 09:10 release.' :
    released < received ? 'First gap at transfer. It precedes receipt.' :
    received > '09:10' ? 'First gap after 09:10. The item lacks a holder until ' + received + '.' :
    'The times are in order. Verify the signatures separately.';
  return <div className={s.feedback}>
    <strong>Check a copy · EV-16</strong>
    <p>First release at 09:10 UTC. All times are on the same day.</p>
    <div className={s.fields}>
      <label>Received at<input aria-label="Received at" type="time" value={received} onChange={e => setReceived(e.target.value)} /></label>
      <label>Next release<input aria-label="Next release" type="time" value={released} onChange={e => setReleased(e.target.value)} /></label>
    </div>
    <p role="status">{gap}</p>
  </div>;
}

type Decision = ReviewExample['decision'];

export default function Review({ id, openApp }: { id: string; openApp?: OpenCompanion }) {
  const cases = reviewExamples[id];
  const [current, select] = useState(0);
  const [answers, answer] = useState<Record<string, Decision>>({});
  const flagged = cases.filter(c => answers[c.id] === 'flag');
  const [task, setTask] = useState('Read only');
  const [start, setStart] = useState('23:50');
  const [minutes, setMinutes] = useState('30');
  const [h, m] = start.split(':').map(Number);
  const offset = (h * 60 + m - 23 * 60 - 30 + 1440) % 1440;
  const item = cases[current];
  const decision = answers[item.id];
  const done = Object.keys(answers).length;
  const matched = cases.filter(c => answers[c.id] === c.decision).length;
  const next = cases.findIndex(entry => !answers[entry.id]);
  const label = (d: Decision) => d === 'accept' ? 'Accept' : 'Flag';

  return (
    <div className={s.review}>
      <div className={s.panel}>
        <div className={s.toolbar}><h2>Sample cases</h2><span className={s.count}>{done} / {cases.length}</span></div>
        <div className={s.cases}>
          {cases.map((entry, i) => (
            <button key={entry.id} type="button" aria-pressed={current === i}
              onClick={() => select(i)}>
              <span>{String(i + 1).padStart(2, '0')}</span>
              <strong>{entry.name}</strong>
              {answers[entry.id] && <small>{label(answers[entry.id])}</small>}
            </button>
          ))}
        </div>
        <p className={s.caption}>{done === cases.length ? matched + ' of ' + done + ' decisions match the review notes.' :
          'Accept an expected record. Flag a discrepancy for follow-up.'}</p>
      </div>
      <div className={s.panel}>
        <span className={s.eyebrow}>{item.source}</span>
        <h2 className={s.caseTitle}>{item.name}</h2>
        <dl className={s.facts}>
          {item.fields.map(([field, value]) => <div key={field}><dt>{field}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className={s.choices} role="group" aria-label="Review decision">
          {(['accept', 'flag'] as const).map(option =>
            <button key={option} type="button" aria-pressed={decision === option}
              onClick={() => answer({ ...answers, [item.id]: option })}>{label(option)}</button>)}
          {decision && next >= 0 && <button type="button" className={s.next}
            onClick={() => select(next)}>Next case →</button>}
        </div>
        {id === 'exposure-review' && <details className={s.diff}>
          <summary>Release checklist ({flagged.length})</summary>
          {flagged.length ? flagged.map(c => <p key={c.id}><strong>{c.name}</strong> · {c.next}</p>) :
            'Flag a document to collect its revision advice.'}
        </details>}
        {id === 'inbox-triage' && openApp && <button className={s.link} type="button" onClick={() =>
          openApp('mail-auth', { inboxExample: item.id, handoff: Date.now() })}>Open example in Mail Authentication →</button>}
        {id === 'process-review' && <details className={s.diff}><summary>Maintenance calendar · overnight shift</summary>
          <p>Approved nightly from 23:30 to 00:30 UTC. Try a run crossing midnight.</p>
          <div className={s.fields}>
            <label>Job start<input aria-label="Job start" type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
            <label>Duration in minutes<input aria-label="Duration in minutes" type="number" min={1} max={1440} value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
          </div>
          <p role="status">{!start || !Number.isInteger(+minutes) || +minutes < 1 || +minutes > 1440 ? 'Enter a valid time and 1–1,440 minutes.' :
            offset >= 60 ? 'Starts outside the window.' : offset + +minutes <= 60 ? 'Fits the approved window.' :
            (offset + +minutes - 60) + ' min beyond the window.'}</p>
        </details>}
        {id === 'startup-audit' && <StartupChanges />}
        {id === 'access-review' && <details className={s.diff}><summary>Compare task permissions</summary>
          <p>Granted · Read and edit the assigned calendar</p>
          <div className={s.choices}>{['Read only','Update events'].map(name =>
            <button key={name} type="button" aria-pressed={task===name} onClick={()=>setTask(name)}>{name}</button>)}</div>
          <p role="status">{task==='Read only' ? 'Extra permission · Edit. Use the calendar viewer role for a read-only task.' :
            'The editor role matches the task. Keep it limited to this calendar.'}</p>
        </details>}
        {id === 'evidence-log' && <Handoffs />}
        <div role="status" aria-live="polite">
          {decision && <div className={s.feedback}>
            <strong className={decision === item.decision ? s.good : s.warn}>
              {decision === item.decision ? 'Matches the review' : 'Review again'} · {label(item.decision)}
            </strong>
            <p>{item.reason}</p><p>{item.next}</p>
          </div>}
        </div>
      </div>
    </div>
  );
}
