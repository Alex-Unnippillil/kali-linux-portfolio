import React, { useId, useState, type KeyboardEvent } from 'react';
import type { DesktopLab } from '../../../data/desktopLabs';
import styles from './SignalChart.module.css';

type ChartId = Extract<DesktopLab, { kind: 'chart' }>['id'];
type Sample = [name: string, observed: number, reference: number, guidance: string];
type Chart = {
  heading: string;
  period: string;
  metric: string;
  observed: string;
  reference: string;
  unit: string;
  rule: 'minimum' | 'maximum';
  threshold: number;
  samples: Sample[];
};

const charts: Record<ChartId, Chart> = {
  'log-coverage': {
    heading: 'Receipt by source', period: '24-hour sample', metric: 'of expected events',
    observed: 'Received', reference: 'Expected', unit: 'events', rule: 'minimum', threshold: 95,
    samples: [
      ['Sign-ins', 23760, 24000, 'Compare sign-in totals with the event ledger for the same 24 hours.'],
      ['Storage', 6120, 7200, 'Check the sample collection schedule for gaps before counting events as lost.'],
      ['Mail', 9600, 9600, 'Check for duplicate deliveries before recording complete coverage.'],
      ['Print', 1140, 1200, 'Compare the print queue totals with the collector’s reporting window.'],
      ['Catalog', 4416, 4800, 'Check whether delayed catalog updates belong to the following reporting period.'],
    ],
  },
  'mfa-coverage': {
    heading: 'Enrollment by team', period: 'Roster snapshot', metric: 'enrolled in MFA',
    observed: 'Enrolled', reference: 'Eligible', unit: 'people', rule: 'minimum', threshold: 90,
    samples: [
      ['Studio', 19, 20, 'Confirm that the team roster includes recent hires before closing the review.'],
      ['Retail', 24, 30, 'Compare the roster with the onboarding list and plan enrollment support for new staff.'],
      ['Archive', 3, 3, 'For small teams, round required enrollment up to the next whole person. Review new members when the roster changes.'],
      ['Finance', 22, 25, 'Check enrollment deadlines for pending invitations and assign an owner for follow-up.'],
      ['Support', 36, 40, 'Check for open enrollment exceptions before signing off the support roster.'],
    ],
  },
  'traffic-baseline': {
    heading: 'Hourly connections', period: 'Hour starting, UTC', metric: 'of the hourly baseline',
    observed: 'Connections', reference: 'Usual count', unit: 'connections', rule: 'maximum', threshold: 125,
    samples: [
      ['08:00', 552, 480, 'Compare the opening hour with the same weekday in the sample schedule.'],
      ['09:00', 936, 600, 'Check the sample calendar for a scheduled staff meeting before escalating the increase.'],
      ['10:00', 960, 960, 'Keep this hour as a reference for a typical midmorning workload.'],
      ['11:00', 972, 720, 'Review planned batch activity and compare the count with the adjacent hours.'],
      ['12:00', 750, 600, 'Check whether the lunch shift overlaps with a scheduled service update.'],
    ],
  },
  'transfer-watch': {
    heading: 'Outbound by team', period: 'One-day sample', metric: 'of the daily limit',
    observed: 'Sent', reference: 'Daily limit', unit: 'MB', rule: 'maximum', threshold: 100,
    samples: [
      ['Studio', 720, 1000, 'Match the sample volume to the approved media delivery schedule.'],
      ['Archive', 2280, 1600, 'Check the archive manifest for a scheduled delivery or a documented exception.'],
      ['Records', 1380, 1200, 'Compare the daily total with the approved reporting batch and its size estimate.'],
      ['Design', 2400, 2400, 'Check the delivery plan before approving additional transfers for this day.'],
      ['Finance', 1080, 2000, 'Record the daily total alongside the approved reporting calendar.'],
    ],
  },
};

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const rate = ([, observed, reference]: Sample) => (100 * observed) / reference;
const singular: Record<string, string> = { people: 'person', events: 'event', connections: 'connection', MB: 'MB' };

export default function SignalChart({ id }: { id: ChartId }) {
  const [alternate,setAlternate] = useState(false);
  const alternateData = id==='traffic-baseline' ? [490, 600, null, 870, 612] : [23800, null, 9500, 0, 4660];
  const compare = id==='traffic-baseline' || id==='log-coverage';
  const chart = { ...charts[id], samples: charts[id].samples.map((row, i): Sample =>
    alternate ? [row[0], alternateData[i] ?? 0, row[2], row[3]] : row) };
  const missing = (i:number) => alternate && alternateData[i]===null;
  const minimum = chart.rule === 'minimum';
  const scale = minimum ? 100 : 200;
  const [threshold, setThreshold] = useState(chart.threshold);
  const needsReview = (sample: Sample) => minimum ? rate(sample) < threshold : rate(sample) > threshold;
  const [selected, setSelected] = useState(() => Math.max(0, chart.samples.findIndex(needsReview)));
  const sliderId = useId();
  const current = chart.samples[selected];
  const [name, observed, reference, guidance] = current;
  const total = chart.samples.filter((sample,i)=>!missing(i) && needsReview(sample)).length;
  const flagged = needsReview(current);
  // A minimum needs the next whole unit, while a maximum permits only complete units.
  const boundary = (minimum ? Math.ceil : Math.floor)((reference * threshold) / 100);
  const difference = observed - boundary;
  const amount = (value: number) => `${number.format(value)} ${value === 1 ? singular[chart.unit] : chart.unit}`;
  const status = flagged ? (minimum ? 'Below target' : 'Above threshold') : (minimum ? 'Meets target' : 'Within threshold');

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const count = chart.samples.length;
    let next: number;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowLeft': next = (selected + count - 1) % count; break;
      case 'ArrowDown':
      case 'ArrowRight': next = (selected + 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    setSelected(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next].focus();
  }

  return (
    <div className={styles.layout}>
      <section className={styles.panel}>
        <div className={styles.heading}>
          <h2>{chart.heading}</h2>
          <span className={total ? styles.warning : styles.clear}>{total} to review</span>
        </div>
        <div className={styles.scale}>
          <span>{chart.period}</span>
          <span>Scale 0–{scale}%</span>
        </div>
        <div role="radiogroup" aria-label={chart.heading} onKeyDown={navigate} className={styles.rows}>
          {chart.samples.map((sample, index) => {
            const percent = missing(index) ? 'N/A' : number.format(rate(sample)) + '%';
            const review = !missing(index) && needsReview(sample);
            return (
              <button
                key={sample[0]} className={styles.row} type="button" role="radio"
                aria-label={`${sample[0]}, ${percent} ${chart.metric}, ${missing(index)?'unavailable':review ? 'review' : 'in range'}`}
                aria-checked={selected === index} tabIndex={selected === index ? 0 : -1}
                data-review={review} onClick={() => setSelected(index)}
              >
                <span>{sample[0]}</span>
                <span className={styles.track}>
                  <span className={styles.bar} style={{ width: `${rate(sample) * 100 / scale}%` }} />
                  <span className={styles.marker} style={{ left: `${threshold * 100 / scale}%` }} />
                </span>
                <span className={styles.percent}>
                  {review && <span aria-hidden="true" className={styles.flag}>!</span>}
                  {percent}
                </span>
              </button>
            );
          })}
        </div>
        <div className={styles.control}>
          <label id={sliderId + '-label'} htmlFor={sliderId}>{minimum ? 'Review below' : 'Review above'}</label>
          <strong>{threshold}% {chart.metric}</strong>
          <input
            id={sliderId} type="range" min={0} max={scale} step={1} value={threshold}
            aria-labelledby={sliderId + '-label'}
            aria-valuetext={`${threshold}% ${chart.metric}`}
            onChange={event => setThreshold(event.currentTarget.valueAsNumber)}
          />
        </div>
        {compare && <div className={styles.scale}><button type="button" aria-pressed={alternate} onClick={()=>setAlternate(!alternate)}>
          {alternate?'Day 2 · show Day 1':'Day 1 · compare Day 2'}
        </button></div>}
      </section>
      <section className={styles.panel} aria-label="Selected sample" data-result="true">
        {compare && <p className={styles.comparison}>Day 1 · {amount(charts[id].samples[selected][1])}<br/>
          Day 2 · {alternateData[selected]===null?'Unavailable':amount(alternateData[selected]!)}</p>}
        {missing(selected) ? <p role="status">{name} · Source unavailable. No reading was reported. This row is excluded from review totals.</p>:<>
        <div className={styles.heading}>
          <h2>{name}</h2>
          <span className={flagged ? styles.warning : styles.clear}>{status}</span>
        </div>
        <p className={styles.metric}><strong>{number.format(rate(current))}%</strong> {chart.metric}</p>
        <dl className={styles.values}>
          <div><dt>{chart.observed}</dt><dd>{amount(observed)}</dd></div>
          <div><dt>{chart.reference}</dt><dd>{amount(reference)}</dd></div>
          <div><dt>{minimum ? 'Minimum' : 'Maximum'} at {threshold}%</dt><dd>{amount(boundary)}</dd></div>
        </dl>
        <div className={styles.guidance}>
          <strong role="status">
            {difference === 0 ? (rate(current) === threshold ? 'Exactly at the threshold' : 'At the rounded threshold') :
              `${amount(Math.abs(difference))} ${difference < 0 ? 'below' : 'above'} the threshold`}
          </strong>
          {id==='mfa-coverage' && <p>{Math.max(0,-difference)} additional {difference===-1?'enrollment':'enrollments'} needed · {boundary} of {reference} required.</p>}
          {id==='transfer-watch' && <p>{amount(Math.max(0,-difference))} remaining · {amount(Math.max(0,difference))} over the selected allowance.</p>}
          <p>{guidance}</p>
        </div></>}
      </section>
    </div>
  );
}
