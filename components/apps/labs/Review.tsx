import React, { useState } from 'react';
import { reviewExamples, type ReviewExample } from '../../../data/reviewExamples';
import s from './Lab.module.css';

type Decision = ReviewExample['decision'];

export default function Review({ id }: { id: string }) {
  const cases = reviewExamples[id];
  const [current, select] = useState(0);
  const [answers, answer] = useState<Record<string, Decision>>({});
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
