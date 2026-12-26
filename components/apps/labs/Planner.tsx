import React, { useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import { plans, type PlannerId } from './plans';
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

export default function Planner({ id }: { id: PlannerId }) {
  const plan = plans[id];
  const [inputs, setInputs] = useState(() => Object.values(plan.presets)[0].map(String));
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
                onClick={() => setInputs(example.map(String))}>{name}</button>)}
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
                  onChange={e => setInputs(inputs.map((v, j) => j === i ? e.target.value : v))} />
                <span>{unit}</span>
              </span>
              {invalid[i] && <span className={s.warn}>Use {min}–{max} in steps of {step}.</span>}
            </label>)}
        </div>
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
        </>}
      </div>
    </div>
  );
}
