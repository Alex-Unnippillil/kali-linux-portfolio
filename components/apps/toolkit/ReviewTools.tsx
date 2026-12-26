import React, { useState } from 'react';
import ReviewImage from './ReviewImage';
import { ComponentLedger, EventGaps, JobJournal } from './ReviewRecords';
import { AccessPolicy, MailAuth, ModeInspector } from './ReviewPolicies';
import s from './Toolkit.module.css';
import c from './ReviewTools.module.css';

const intervals = ['minutes', 'hours', 'days', 'weeks'] as const;
type Interval = typeof intervals[number];
const presets: [string, number, Interval][] = [
  ['Hourly', 1, 'hours'], ['Daily', 1, 'days'], ['Weekly', 1, 'weeks'],
];
const localDateTime = (date: Date) => {
  const padded = (value: number) => String(value).padStart(2, '0');
  return [date.getFullYear(), padded(date.getMonth() + 1), padded(date.getDate())].join('-') +
    'T' + padded(date.getHours()) + ':' + padded(date.getMinutes());
};

function schedule(start: string, count: string, interval: Interval) {
  const base = new Date(start);
  if (!Number.isFinite(base.valueOf()) || localDateTime(base) !== start) {
    return { error: 'Choose a valid local date and time, including the minutes.' };
  }
  const step = Number(count);
  if (!Number.isInteger(step) || step < 1 || step > 365) {
    return { error: 'Enter a whole interval from 1 to 365.' };
  }
  const runs = Array.from({ length: 5 }, (_, i) => {
    const units = (i + 1) * step;
    const date = new Date(base);
    if (interval === 'days' || interval === 'weeks') {
      date.setDate(base.getDate() + units * (interval === 'weeks' ? 7 : 1));
    } else {
      date.setTime(base.valueOf() + units * (interval === 'hours' ? 3600000 : 60000));
    }
    return date;
  });
  if (runs.some(date => !Number.isFinite(date.valueOf()) || date.getFullYear() > 9999)) {
    return { error: 'Choose an earlier start or a shorter interval to keep runs within year 9999.' };
  }
  return { runs };
}

function ScheduleViewer() {
  const [start, setStart] = useState(() => localDateTime(new Date()));
  const [count, setCount] = useState('6');
  const [interval, setIntervalUnit] = useState<Interval>('hours');
  const result = schedule(start, count, interval);
  const format = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  });
  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <h2>Maintenance interval</h2>
        <label>Last run in local time
          <input type="datetime-local" aria-label="Last run in local time" value={start}
            onChange={e => setStart(e.target.value)} />
        </label>
        <div className={s.fields}>
          <label>Repeat every
            <input type="number" min="1" max="365" step="1" aria-label="Repeat every" value={count}
              onChange={e => setCount(e.target.value)} />
          </label>
          <label>Interval unit
            <select aria-label="Interval unit" value={interval} onChange={e => setIntervalUnit(e.target.value as Interval)}>
              {intervals.map(unit => <option key={unit} value={unit}>{unit}</option>)}
            </select>
          </label>
        </div>
        <div className={s.actions}>
          {presets.map(([label, n, unit]) =>
            <button key={label} type="button" aria-pressed={Number(count) === n && interval === unit}
              onClick={() => { setCount(String(n)); setIntervalUnit(unit); }}>{label}</button>)}
        </div>
        <p className={s.muted}>Minutes and hours count elapsed time. Days and weeks follow the local calendar, including clock changes.</p>
      </section>
      <section className={s.panel + ' ' + s.stack}>
        <h2>Next five runs</h2>
        {'error' in result ? <p role="status" className={s.warn}>{result.error}</p> : <>
          <p className={s.muted} role="status">Every {count} {Number(count) === 1 ? interval.slice(0, -1) : interval} after the selected run</p>
          <ol className={c.runs}>
            {result.runs.map((date, i) => (
              <li key={i}>
                <span className={s.badge}>{i + 1}</span>
                <time dateTime={date.toISOString()}>{format.format(date)}</time>
              </li>
            ))}
          </ol>
        </>}
      </section>
    </div>
  );
}

export default function ReviewTools({ id }: { id: string }) {
  switch (id) {
    case 'image-privacy': return <ReviewImage />;
    case 'component-ledger': return <ComponentLedger />;
    case 'mail-auth': return <MailAuth />;
    case 'job-journal': return <JobJournal />;
    case 'schedule-viewer': return <ScheduleViewer />;
    case 'mode-inspector': return <ModeInspector />;
    case 'event-gaps': return <EventGaps />;
    case 'access-policy': return <AccessPolicy />;
    default: return <p role="alert">This utility is unavailable.</p>;
  }
}
