import React, { useEffect, useMemo, useRef, useState } from 'react';
import { copyToClipboard } from '../../../utils/clipboard';
import s from './Toolkit.module.css';
import a from './Analysis.module.css';

function Copy({ text, label, children }: { text: string; label: string; children?: React.ReactNode }) {
  const [feedback, setFeedback] = useState('');
  useEffect(() => setFeedback(''), [text]);
  return (
    <div className={s.actions}>
      <button type="button" disabled={!text.trim()} onClick={async () => {
        const copied = await copyToClipboard(text);
        setFeedback(copied ? 'Copied' : 'Clipboard unavailable. Select the result to copy manually.');
      }}>{label}</button>
      {children}
      <span className={s.muted} role="status">{feedback}</span>
    </div>
  );
}

const example = 'Please send the draft to alex@example.test.\nCall +1 (202) 555-0148 for questions.';

type MaskRange = { start: number; end: number; kind: 'email' | 'phone' | 'redacted' };

function mask(text: string, manual: MaskRange[]) {
  const ranges = [...manual];
  let emails = 0;
  let phones = 0;
  // Preserve source offsets and avoid detecting phone numbers inside email addresses.
  const remaining = text.replace(/[\w.+%-]{1,64}@[\w-]+(?:\.[\w-]+)+/gi, (match, start) => {
    emails++;
    ranges.push({ start, end: start + match.length, kind: 'email' });
    return '#'.repeat(match.length);
  });
  for (const found of remaining.matchAll(/\+?\(?\d(?:[ \t().-]{0,3}\d){6,14}(?!\d)/g)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(found[0])) continue;
    phones++;
    ranges.push({ start: found.index, end: found.index + found[0].length, kind: 'phone' });
  }
  // A selection crossing an automatic match must never uncover part of it.
  const merged: MaskRange[] = [];
  for (const range of ranges.sort((left, right) => left.start - right.start)) {
    const previous = merged[merged.length - 1];
    if (previous && previous.end > range.start) {
      previous.end = Math.max(previous.end, range.end);
      previous.kind = 'redacted';
    } else merged.push({ ...range });
  }
  let cursor = 0;
  const preview = merged.map(({ start, end, kind }) => {
    const visible = text.slice(cursor, start);
    cursor = end;
    return visible + '[' + kind + ']';
  }).join('') + text.slice(cursor);
  return { preview, emails, phones, merged };
}

export function RedactionDesk() {
  const [text, setText] = useState(example);
  const [manual, setManual] = useState<MaskRange[]>([]);
  const [review, setReview] = useState(-1);
  const [message, setMessage] = useState('');
  const source = useRef<HTMLTextAreaElement>(null);
  const result = useRef<HTMLTextAreaElement>(null);
  const { preview, emails, phones, merged } = useMemo(() => mask(text, manual), [text, manual]);

  function update(ranges: MaskRange[], value = text) {
    setReview(-1);
    setMessage('');
    setManual(ranges);
    setText(value);
  }

  function maskSelection() {
    const field = source.current;
    if (!field) return;
    const { selectionStart: start, selectionEnd: end } = field;
    if (!text.slice(start, end).trim()) {
      setMessage('Select a word or phrase in Original text first.');
      field.focus();
      return;
    }
    if (manual.some(range => range.start <= start && range.end >= end)) {
      setMessage('This selection is already masked.');
      return;
    }
    update([...manual, { start, end, kind: 'redacted' }]);
  }

  function reviewNext() {
    const next = (review + 1) % merged.length;
    const range = merged[next];
    source.current?.focus();
    source.current?.setSelectionRange(range.start, range.end);
    setReview(next);
    const kind = range.kind === 'redacted' ? 'manual selection' : range.kind;
    setMessage('Reviewing ' + kind + ' · ' + (next + 1) + ' of ' + merged.length);
  }

  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Original text
          <textarea ref={source} aria-label="Original text" rows={6} value={text} spellCheck={false} autoComplete="off"
            readOnly={manual.length > 0} onChange={event => update([], event.target.value)} placeholder="Paste a message here" />
        </label>
        <div className={s.actions}>
          <button type="button" className={s.primary} onClick={maskSelection} disabled={!text}>Mask selection</button>
          <button type="button" onClick={reviewNext} disabled={!merged.length}>Review next</button>
          {manual.length > 0 && <>
            <button type="button" onClick={() => update(manual.slice(0, -1))}>Undo mask</button>
            <button type="button" onClick={() => update([])}>Clear masks</button>
          </>}
        </div>
        <p className={s.muted} role="status">{message || (manual.length
          ? 'Select more text to mask it. Clear manual masks to edit the original.'
          : 'Select any name or phrase to mask it. Your text stays in this window.')}</p>
        <div className={s.actions}>
          <button type="button" onClick={() => update([], '')} disabled={!text}>Clear text</button>
          <button type="button" onClick={() => update([], example)}>Load sample</button>
        </div>
      </section>
      <section className={s.panel}>
        <label>Masked preview
          <textarea ref={result} aria-label="Masked preview" rows={6} value={preview} readOnly spellCheck={false} placeholder="Enter text to see a preview" />
        </label>
        <p className={s.muted} role="status">
          {emails} email {emails === 1 ? 'address' : 'addresses'} · {phones} phone {phones === 1 ? 'number' : 'numbers'} · {manual.length} manual
        </p>
        <Copy text={preview} label="Copy preview">
          <button type="button" disabled={!preview.trim()} onClick={() => {
            result.current?.focus();
            result.current?.select();
          }}>Select preview</button>
        </Copy>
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

function CalendarDownload({ anchor, points }: { anchor: string; points: ReturnType<typeof schedule> }) {
  const [failed, setFailed] = useState(false);

  function download() {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kali Portfolio//Backup Calendar//EN'];
    for (const [date, rules] of points) {
      const day = date.replace(/-/g, '');
      // Date-only events stay on the selected day, even across time zones.
      lines.push('BEGIN:VEVENT', 'UID:restore-' + day + '@kali-portfolio.local',
        'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day, 'DURATION:P1D',
        'SUMMARY:Restore point - ' + rules.join(' / '), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR', '');
    let url: string | undefined;
    try {
      const calendar = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
      url = URL.createObjectURL(calendar);
      const link = document.createElement('a');
      link.download = 'backup-' + anchor + '.ics';
      link.href = url;
      link.click();
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      if (url) {
        const objectURL = url;
        window.setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
      }
    }
  }

  return (
    <div className={s.actions}>
      <button type="button" className={s.primary} onClick={download}>Download ICS</button>
      <span className={s.muted}>One all-day event per date</span>
      {failed && <p role="alert" className={s.warn}>Calendar download unavailable. Try again in a browser that supports file downloads.</p>}
    </div>
  );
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
            <CalendarDownload anchor={anchor} points={points} />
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

const batchLimit = 500;

function convertBatch(text: string, input: number, output: number, zone: string) {
  const lines = text.split('\n');
  const results: string[] = [];
  const errors: { line: number; start: number; end: number }[] = [];
  const formatter = output === 3
    ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'long', timeZone: zone })
    : undefined;
  let offset = 0;
  for (const [index, row] of lines.entries()) {
    const start = offset;
    offset += row.length + 1;
    const value = row.trim();
    if (!value) continue;
    if (results.length + errors.length === batchLimit) return null;
    const instant = parseInstant(value, input);
    if (!instant) {
      errors.push({ line: index + 1, start, end: start + row.length });
    } else {
      results.push(formatter ? formatter.format(instant) : valuesFor(instant)[output]);
    }
  }
  return { results, errors };
}

function BatchConverter({ active }: { active: boolean }) {
  const [text, setText] = useState('');
  const [input, setInput] = useState(0);
  const [output, setOutput] = useState(2);
  const [zone, setZone] = useState('UTC');
  const source = useRef<HTMLTextAreaElement>(null);
  const summary = useMemo(() => convertBatch(text, input, output, zone), [text, input, output, zone]);
  if (!active) return null;
  const result = summary?.results.join('\n') ?? '';
  const error = ['Invalid seconds or date range', 'Invalid whole milliseconds or date range',
    'Invalid date or missing time zone'][input];
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Input format
          <select value={input} onChange={event => setInput(Number(event.target.value))}>
            {formats.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        <label>Batch timestamps
          <textarea ref={source} aria-label="Batch timestamps" rows={6} value={text} spellCheck={false} autoComplete="off"
            aria-invalid={!summary || summary.errors.length > 0}
            onChange={event => setText(event.target.value)} placeholder="One timestamp per line" />
        </label>
        <p className={s.muted}>Up to {batchLimit} nonblank lines. {input === 2
          ? 'Use a date alone or include Z or an offset with a time.'
          : input === 0 ? 'Use up to three decimal places.' : 'Use whole milliseconds.'}</p>
        <div className={s.actions}>
          <button type="button" disabled={!text} onClick={() => setText('')}>Clear batch</button>
        </div>
      </section>
      <section className={s.panel}>
        <label>Output format
          <select value={output} onChange={event => setOutput(Number(event.target.value))}>
            {[...formats, 'Date and time'].map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
        </label>
        {output === 3 && <label>Display time zone
          <select value={zone} onChange={event => setZone(event.target.value)}>
            {zones.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        <label>Batch results
          <textarea aria-label="Batch results" rows={6} value={result} readOnly spellCheck={false}
            placeholder="Valid results appear in input order" />
        </label>
        {summary ? (
          <>
            <p role="status" className={s.muted}>{summary.results.length} converted · {summary.errors.length} invalid</p>
            {summary.errors.length > 0 && (
              <div className={s.stack}>
                <p className={s.warn}>Invalid lines are omitted. Choose a line to edit it.</p>
                <ol aria-label="Lines to review" className={a.lineErrors}>
                  {summary.errors.map(({ line, start, end }) => (
                    <li key={line}>
                      <button type="button" onClick={() => {
                        source.current?.focus();
                        source.current?.setSelectionRange(start, end);
                      }}>Line {line} · {error}</button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        ) : <p role="alert" className={s.warn}>Use {batchLimit} nonblank lines or fewer. Split the batch to convert all rows.</p>}
        <Copy text={result} label="Copy valid results" />
      </section>
    </div>
  );
}

export function TimeConverter() {
  const [batch, setBatch] = useState(false);
  return (
    <div className={s.stack}>
      <div className={s.actions} role="group" aria-label="Conversion mode">
        <button type="button" aria-pressed={!batch} onClick={() => setBatch(false)}>Single</button>
        <button type="button" aria-pressed={batch} onClick={() => setBatch(true)}>Batch</button>
      </div>
      <SingleConverter active={!batch} />
      <BatchConverter active={batch} />
    </div>
  );
}

function SingleConverter({ active }: { active: boolean }) {
  const [format, setFormat] = useState(0);
  const [value, setValue] = useState('1704067200');
  const [zone, setZone] = useState('UTC');
  if (!active) return null;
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
