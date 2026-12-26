import React, { useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import { plans, type PlannerId } from './plans';
import type { OpenCompanion } from './index';
import { schedule } from '../toolkit/toolTime';
import s from './Lab.module.css';

function CopyEstimate({ text }: { text: string }) {
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready');
  return (
    <div className={s.copy}>
      <button type="button" onClick={async () => setStatus(await copyToClipboard(text) ? 'copied' : 'manual')}>
        {status === 'copied' ? 'Copied' : 'Copy estimate'}
      </button>
      {status === 'manual' && <label>Select and copy the estimate
        <textarea aria-label="Estimate text" readOnly rows={5} value={text} onFocus={e => e.currentTarget.select()} />
      </label>}
    </div>
  );
}

export default function Planner({ id, openApp }: { id: PlannerId; openApp?: OpenCompanion }) {
  const plan = plans[id];
  const [inputs, setInputs] = useState(() => Object.values(plan.presets)[0].map(String));
  const [seats, setSeats] = useState('8');
  const [month, setMonth] = useState('');
  const policy = { anchor: '2026-05-31', daily: 7, weekly: 4, monthly: 3 };
  const values = inputs.map(Number);
  const invalid = plan.fields.map(([, , min, max, step = 1], i) => {
    const n = values[i];
    return !inputs[i] || !Number.isFinite(n) || n < min || n > max ||
      Math.abs(n / step - Math.round(n / step)) > 1e-6;
  });
  const tooLong = id === 'service-budget' && values[2] + values[3] > values[1] * 1440;
  const result = invalid.includes(true) || tooLong ? null : plan.evaluate(values);

  const summary = result ? [
    result.value + ' ' + result.label,
    ...plan.fields.map(([name, unit], i) => name + ' ' + inputs[i] + ' ' + unit),
    result.guidance,
  ].join('\n') : '';

  return (
    <div className={s.columns}>
      <div className={s.panel}>
        <div className={s.toolbar}>
          <h2>Inputs</h2>
          <div className={s.choices} role="group" aria-label="Example configurations">
            {Object.entries(plan.presets).map(([name, example]) =>
              <button type="button" key={name}
                aria-pressed={example.every((n, i) => n === values[i] && !invalid[i])}
                onClick={() => { setMonth(''); setInputs(example.map(String)); }}>{name}</button>)}
          </div>
        </div>
        <div className={s.fields}>
          {plan.fields.map(([name, unit, min, max, step = 1], i) =>
            <label key={name + i}>
              {name}
              <span className={s.inputLine}>
                <input type="number" inputMode={step < 1 ? 'decimal' : 'numeric'}
                  aria-label={name + ' (' + unit + ')'}
                  aria-invalid={invalid[i]} min={min} max={max} step={step} value={inputs[i]}
                  onChange={e => { if(i===1)setMonth(''); setInputs(inputs.map((v, j) => j === i ? e.target.value : v)); }} />
                <span>{unit}</span>
              </span>
              {invalid[i] && <span className={s.warn}>Use {min}–{max} in steps of {step}.</span>}
            </label>)}
        </div>
        {id === 'service-budget' && <label className={s.extra}>Use a calendar month
          <input type="month" aria-label="Calendar month" min="1900-01" max="9999-12" value={month} onChange={e => {
            const value=e.target.value;
            setMonth(value);
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || !e.target.validity.valid) return;
            const [year,m]=value.split('-').map(Number);
            const days=new Date(Date.UTC(year,m,0)).getUTCDate();
            setInputs(inputs.map((s,i)=>i===1?String(days):s));
          }} /></label>}
        <details className={s.method}><summary>How this works</summary>{plan.method}</details>
      </div>
      <div className={s.panel} data-result="true" role="status" aria-live="polite" aria-atomic="true">
        {!result ? <p className={s.warn}>{tooLong ? 'Combined downtime exceeds the measurement window.' : 'Check the highlighted input ranges.'}</p> : <>
          <div className={s.toolbar}>
            <span className={s.eyebrow}>Estimate</span>
            <CopyEstimate key={summary} text={summary} />
          </div>
          <p className={s.value} data-warning={result.warning}>{result.value}</p>
          <h2>{result.label}</h2>
          <div className={s.bars}>
            {result.measures.map(([label, text, ratio]) => (
              <div key={label}>
                <div className={s.measure}><span>{label}</span><strong>{text}</strong></div>
                <div className={s.track} aria-hidden="true">
                  <div data-warning={ratio > 1} style={{ width: Math.min(100, ratio * 100) + '%' }} />
                </div>
              </div>
            ))}
          </div>
          <p className={s.explanation}>{result.guidance}</p>
          {id==='lab-planner' && <div className={s.feedback}>
            <label className={s.extra}>Compare seats<input aria-label="Compare seats" type="number" min={1} max={10000} value={seats} onChange={e=>setSeats(e.target.value)} /></label>
            {+seats>0 && +seats<=10000 && Number.isInteger(+seats) ? <p>
              {+seats>Number(result.value) ? 'Additional capacity' : 'Fits the current host'} · {Math.max(0,+seats*values[1]-values[0])} vCPU,
              {' '}{Math.max(0,+seats*values[3]-values[2])} GiB memory, {Math.max(0,+seats*values[5]-values[4])} GiB disk needed
            </p> : <p>Enter 1–10,000 seats.</p>}
          </div>}
          {id==='retention-planner' && <div className={s.feedback}>
            <strong>Example calendar · {schedule(policy.anchor,[policy.daily,policy.weekly,policy.monthly]).length} distinct dates</strong>
            <p>7 daily, 4 weekly and 3 monthly points through 31 May 2026. This example is separate from the storage estimate.</p>
            {openApp && <button type="button" onClick={()=>openApp('backup-calendar',{retention:policy,handoff:Date.now()})}>Open example in Backup Calendar →</button>}
          </div>}
          {id==='restore-planner' && <p className={s.feedback}>Recovery window · {values[3]} min
            <br/>{values[0]*1024+values[2]*values[1]*60 > values[3]*values[1]*60
              ? 'Shortfall · '+Math.ceil((values[0]*1024+(values[2]-values[3])*values[1]*60)/(values[1]*60))+' min (rounded up)'
              : 'Transfer and verification fit.'}</p>}
        </>}
      </div>
    </div>
  );
}
