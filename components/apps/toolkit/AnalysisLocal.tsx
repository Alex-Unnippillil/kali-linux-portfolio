import React, { useEffect, useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import s from './Toolkit.module.css';
import a from './Analysis.module.css';

function Copy({ text, label }: { text: string; label: string }) {
  const [feedback, setFeedback] = useState('');
  useEffect(() => setFeedback(''), [text]);
  return (
    <div className={s.actions}>
      <button type="button" disabled={!text.trim()} onClick={async () => {
        const copied = await copyToClipboard(text);
        setFeedback(copied ? 'Copied' : 'Clipboard unavailable. Select the result to copy manually.');
      }}>{label}</button>
      <span className={s.muted} role="status">{feedback}</span>
    </div>
  );
}

const example = 'Please send the draft to alex@example.test.\nCall +1 (202) 555-0148 for questions.';

function mask(text: string) {
  let emails = 0;
  let phones = 0;
  const preview = text
    .replace(/[\w.+%-]{1,64}@[\w-]+(?:\.[\w-]+)+/gi, () => {
      emails++;
      return '[email]';
    })
    .replace(/\+?\(?\d(?:[ \t().-]{0,3}\d){6,14}(?!\d)/g, match => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(match)) return match;
      phones++;
      return '[phone]';
    });
  return { preview, emails, phones };
}

export function RedactionDesk() {
  const [text, setText] = useState(example);
  const { preview, emails, phones } = mask(text);
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Original text
          <textarea aria-label="Original text" rows={6} value={text} spellCheck={false} autoComplete="off"
            onChange={event => setText(event.target.value)} placeholder="Paste a message here" />
        </label>
        <div className={s.actions}>
          <button type="button" onClick={() => setText('')} disabled={!text}>Clear text</button>
          <button type="button" onClick={() => setText(example)}>Load sample</button>
        </div>
        <p className={s.muted}>Text stays in this window. Only the preview can be copied with the button.</p>
      </section>
      <section className={s.panel}>
        <label>Masked preview
          <textarea aria-label="Masked preview" rows={6} value={preview} readOnly spellCheck={false} placeholder="Enter text to see a preview" />
        </label>
        <p className={s.muted} role="status">{emails} email {emails === 1 ? 'address' : 'addresses'} · {phones} phone {phones === 1 ? 'number' : 'numbers'}</p>
        <Copy text={preview} label="Copy preview" />
        <p className={s.note}>Review before sharing. Unusual formats may be missed, and other long numbers can match.</p>
      </section>
    </div>
  );
}

const periods = ['Daily', 'Weekly', 'Monthly'] as const;
const limits = [90, 52, 24];

function schedule(anchor: string, counts: number[]) {
  const end = new Date(anchor + 'T00:00:00Z');
  const points = new Map<string, string[]>();
  const add = (day: Date, period: string) => {
    const date = day.toISOString().slice(0, 10);
    points.set(date, [...(points.get(date) ?? []), period]);
  };
  for (let index = 0; index < counts[0]; index++) {
    const day = new Date(end);
    day.setUTCDate(day.getUTCDate() - index);
    add(day, periods[0]);
  }
  for (let index = 0; index < counts[1]; index++) {
    const day = new Date(end);
    day.setUTCDate(day.getUTCDate() - day.getUTCDay() - 7 * index);
    add(day, periods[1]);
  }
  // Day zero of the following month handles leap days and uneven month lengths.
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0));
  const month = end.getUTCMonth() + (last <= end ? 1 : 0);
  for (let index = 0; index < counts[2]; index++) {
    add(new Date(Date.UTC(end.getUTCFullYear(), month - index, 0)), periods[2]);
  }
  return [...points].sort(([left], [right]) => right.localeCompare(left));
}

export function BackupCalendar() {
  const [anchor, setAnchor] = useState('2026-05-31');
  const [counts, setCounts] = useState(['7', '4', '3']);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(anchor) && anchor >= '1970-01-01' && Number.isFinite(Date.parse(anchor));
  const invalid = counts.findIndex((value, i) => !/^\d+$/.test(value) || Number(value) > limits[i]);
  const error = !validDate ? 'Choose a date from 1970 through 9999.'
    : invalid !== -1 ? periods[invalid] + ' retention must be a whole number from 0 to ' + limits[invalid] + '.'
      : counts.every(value => !Number(value)) ? 'Keep at least one restore point.' : '';
  const points = error ? [] : schedule(anchor, counts.map(Number));
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Keep through
          <input type="date" aria-label="Keep through" aria-invalid={!validDate} min="1970-01-01" max="9999-12-31"
            value={anchor} onChange={event => setAnchor(event.target.value)} />
        </label>
        <h2>Retention counts</h2>
        <div className={a.counts}>
          {periods.map((period, i) => (
            <label key={period}>{period}
              <input type="number" aria-label={period} min={0} max={limits[i]} step={1} value={counts[i]} aria-invalid={invalid === i}
                onChange={event => setCounts(counts.map((count, index) => i === index ? event.target.value : count))} />
            </label>
          ))}
        </div>
        <p className={s.note}>Keep the most recent days, Sundays and month ends in UTC. One date can satisfy multiple rules.</p>
        {error && <p role="alert" className={s.warn}>{error}</p>}
      </section>
      <section className={s.panel}>
        <h2>Proposed restore points</h2>
        {points.length > 0 ? (
          <>
            <p className={s.metric} role="status">{points.length} unique {points.length === 1 ? 'date' : 'dates'}</p>
            <ol className={a.schedule} aria-label="Retention dates" tabIndex={0}>
              {points.map(([date, rules]) => (
                <li key={date} className={a.pair}>
                  <time dateTime={date}>{date}</time>
                  <span className={s.muted}>{rules.join(' · ')}</span>
                </li>
              ))}
            </ol>
          </>
        ) : <p>Adjust the dates or counts to preview your plan.</p>}
      </section>
    </div>
  );
}

const fileLimit = 20 * 1024 * 1024;

export function FileIntegrity() {
  const [file, setFile] = useState<File>();
  const [expected, setExpected] = useState('');
  const [hash, setHash] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reference = expected.trim().toLowerCase();
  const invalid = !!reference && !/^[0-9a-f]{64}$/.test(reference);
  const calculate = async () => {
    if (!file || file.size > fileLimit || busy) return;
    if (!globalThis.crypto?.subtle) {
      setError('Web Crypto is unavailable. Open this page in a secure browser context.');
      return;
    }
    setBusy(true);
    setError('');
    setHash('');
    try {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      setHash(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''));
    } catch {
      setError('The file could not be read or checked. Choose it again and retry.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Local file
          <input type="file" aria-label="Local file" disabled={busy} onChange={event => {
            const next = event.target.files?.[0];
            setFile(next);
            setHash('');
            setError(next && next.size > fileLimit ? 'Choose a file no larger than 20 MiB.' : '');
          }} />
        </label>
        <p className={s.muted}>{file ? file.size.toLocaleString('en-US') + ' bytes selected' : 'Maximum size 20 MiB. No uploads.'}</p>
        <button type="button" className={s.primary} disabled={!file || file.size > fileLimit || busy} onClick={calculate}>
          {busy ? 'Calculating…' : 'Calculate SHA-256'}
        </button>
        {error && <p className={s.warn} role="alert">{error}</p>}
        <label>Expected SHA-256 (optional)
          <input type="text" aria-label="Expected SHA-256 (optional)" value={expected} autoComplete="off" spellCheck={false} aria-invalid={invalid}
            placeholder="64 hexadecimal characters" onChange={event => setExpected(event.target.value)} />
        </label>
        {invalid && <p role="alert" className={s.warn}>Enter exactly 64 hexadecimal characters.</p>}
      </section>
      <section className={s.panel}>
        <h2>Calculated SHA-256</h2>
        {hash ? (
          <>
            <p className={s.mono}>{hash}</p>
            {reference && !invalid && (
              <p role="status" className={hash === reference ? s.good : s.warn}>{hash === reference ? 'Digests match.' : 'Digests differ.'}</p>
            )}
            <Copy text={hash} label="Copy digest" />
          </>
        ) : <p role="status" className={s.muted}>{busy ? 'Calculating the digest locally…' : 'Choose a file and calculate its digest.'}</p>}
        <p className={s.note}>Compare with a reference digest from a trusted source. This checks file contents only.</p>
      </section>
    </div>
  );
}

const formats = ['Unix seconds', 'Unix milliseconds', 'ISO 8601'] as const;
const zones = ['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

function parseInstant(value: string, format: number) {
  let ms: number;
  if (format === 2) {
    const [date, time] = [value.slice(0, 10), value.slice(10)];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    // Date.parse can normalize invalid days. Validate the day before applying an offset.
    const midnight = Date.parse(date);
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return null;
    if (time && !/^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(time)) return null;
    ms = Date.parse(value);
  } else {
    const pattern = format === 0 ? /^-?\d{1,12}(?:\.\d{1,3})?$/ : /^-?\d{1,15}$/;
    if (!pattern.test(value)) return null;
    ms = format === 0 ? Math.round(Number(value) * 1000) : Number(value);
  }
  const instant = new Date(ms);
  return instant.getUTCFullYear() >= 1 && instant.getUTCFullYear() <= 9999 ? instant : null;
}

const valuesFor = (instant: Date) => [
  String(instant.getTime() / 1000), String(instant.getTime()), instant.toISOString(),
];

export function TimeConverter() {
  const [format, setFormat] = useState(0);
  const [value, setValue] = useState('1704067200');
  const [zone, setZone] = useState('UTC');
  const instant = parseInstant(value.trim(), format);
  const values = instant && valuesFor(instant);
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Input format
          <select value={format} onChange={event => {
            const index = Number(event.target.value);
            if (values) setValue(values[index]);
            setFormat(index);
          }}>
            {formats.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <label>Timestamp
          <input aria-label="Timestamp" value={value} spellCheck={false} aria-invalid={!instant} onChange={event => setValue(event.target.value)} />
        </label>
        {format === 2 && <p className={s.muted}>Dates alone use midnight UTC. Include Z or an offset with times.</p>}
        <label>Display time zone
          <select value={zone} onChange={event => setZone(event.target.value)}>
            {zones.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => setValue(valuesFor(new Date())[format])}>Use current time</button>
      </section>
      <section className={s.panel}>
        {instant && values ? (
          <>
            <h2>{zone.replace(/_/g, ' ')}</h2>
            <p role="status" className={a.date}>{new Intl.DateTimeFormat('en-GB', {
              dateStyle: 'medium', timeStyle: 'long', timeZone: zone,
            }).format(instant)}</p>
            {values.map((result, index) => (
              <div key={formats[index]} className={a.pair}>
                <span className={a.result}><small>{formats[index]}</small><span className={s.mono}>{result}</span></span>
                <Copy text={result} label={'Copy ' + formats[index]} />
              </div>
            ))}
          </>
        ) : (
          <p role="alert" className={s.warn}>{format === 2
            ? 'Use a valid date and time with Z or an offset, such as 2024-01-01T00:00:00Z.'
            : 'Enter a valid timestamp for years 1 to 9999 in the selected units.'}</p>
        )}
      </section>
    </div>
  );
}
