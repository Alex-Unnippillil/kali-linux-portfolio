import React, { useMemo, useState } from 'react';
import { EvidenceInput, exceedsLimit, logLimit } from './EvidenceInput';
import s from './Toolkit.module.css';
import e from './Evidence.module.css';
import { downloadReport } from './downloadReport';

export { ChecksumManifest } from './EvidenceManifest';

const sample = [
  '2026-05-14T10:07:12+02:00 WARN Queue above normal size',
  '2026-05-14T08:00:00Z INFO Archive job started',
  '2026-05-14T08:01:55Z DEBUG Index loaded',
  '2026-05-14T08:04:32Z INFO Source files ready',
  '2026-05-14T08:08:42Z ERROR Storage quota reached',
  'Missing timestamp on this sample line',
  '2026-05-14T08:08:44Z WARNING Retry scheduled',
  '2026-05-14T04:15:02-04:00 INFO Space available',
  '2026-05-14T08:16:23Z INFO Archive job complete',
].join('\n');

const levels = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL', 'FATAL', 'OTHER'];
const linePattern = /^\[?(\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))\]?\s+(.+)$/i;
const pageSize = 25;
type Entry = { time: number; iso: string; level: string; message: string; line: number };

function readLog(text: string) {
  const events: Entry[] = [];
  const invalid: number[] = [];
  if (exceedsLimit(text, logLimit)) return { events, invalid, error: 'The log exceeds 1 MiB.' };
  const lines = text.trimEnd().split(/\r\n?|\n/, 10001);
  if (lines.length > 10000) return { events, invalid, error: 'The log exceeds 10,000 lines.' };
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const match = linePattern.exec(line);
    const time = match ? Date.parse(match[1]) : NaN;
    // Reject calendar dates that Date.parse rolls forward into a later month.
    if (!match || !Number.isFinite(time) ||
        new Date(match[1].slice(0, 10)).toISOString().slice(0, 10) !== match[1].slice(0, 10)) {
      invalid.push(index + 1);
      return;
    }
    const message = match[2];
    const token = /^\[?([a-z]+)\b/i.exec(message)?.[1].toUpperCase();
    const level = token === 'WARNING' ? 'WARN' : token && levels.includes(token) ? token : 'OTHER';
    events.push({ time, iso: new Date(time).toISOString(), message, level, line: index + 1 });
  });
  events.sort((left, right) => left.time - right.time);
  return { events, invalid, error: '' };
}

function Timeline({ events }: { events: Entry[] }) {
  const first = events[0];
  const last = events[events.length - 1];
  const bins = Array<number>(16).fill(0);
  const span = last.time - first.time;
  for (const item of events) {
    const bin = span ? Math.min(15, Math.floor((item.time - first.time) * 16 / span)) : 0;
    bins[bin]++;
  }
  const max = Math.max(...bins);
  return (
    <div className={e.overview}>
      <div className={e.chart} aria-hidden="true">
        {bins.map((count, i) => (
          <span key={i} style={{ height: count ? Math.max(8, count * 100 / max) + '%' : '2px' }} />
        ))}
      </div>
      <div className={s.toolbar}>
        <time dateTime={first.iso}>{first.iso.slice(0, 19).replace('T', ' ')} UTC</time>
        {span > 0 && <time dateTime={last.iso}>{last.iso.slice(0, 19).replace('T', ' ')} UTC</time>}
      </div>
    </div>
  );
}

const defaults = { severity: '', query: '', from: '', before: '', sort: 'oldest', incident: false };

export function LogTimeline() {
  const [text, setText] = useState(sample);
  const [filters, setFilters] = useState(defaults);
  const [page, setPage] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const log = useMemo(() => readLog(text), [text]);
  const from = filters.from ? Date.parse(filters.from + 'Z') : -Infinity;
  const before = filters.before ? Date.parse(filters.before + 'Z') : Infinity;
  const validRange = filters.incident ? from <= before : from < before;
  const { filtered, earlier, later } = useMemo(() => {
    const query = filters.query.toLowerCase().trim();
    const filtered: Entry[] = [];
    let earlier = 0;
    let later = 0;
    for (const item of log.events) {
      if (filters.severity && item.level !== filters.severity) continue;
      if (query && !item.message.toLowerCase().includes(query) && !item.iso.toLowerCase().includes(query)) continue;
      if (item.time < from) earlier++;
      else if (filters.incident ? item.time > before : item.time >= before) later++;
      else filtered.push(item);
    }
    return { filtered, earlier, later };
  }, [log, filters, from, before]);
  const sorted = filters.sort === 'oldest' ? filtered : [...filtered].reverse();
  const visible = sorted.slice(page * pageSize, (page + 1) * pageSize);
  const update = (changes: Partial<typeof defaults>) => {
    setFilters({ ...filters, ...changes });
    setPage(0);
  };
  const replace = (value: string, reset = false) => {
    setText(value);
    setError('');
    setPage(0);
    if (reset) setFilters(defaults);
  };
  const download = () => {
    try {
      // Only normalized, timestamp-prefixed lines go into a plain-text file.
      const lines = sorted.map(item => item.iso + ' ' + item.message.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' '));
      downloadReport('timeline-utc.txt', lines.join('\n') + '\n');
    } catch {
      setError('This browser could not export the filtered log.');
    }
  };
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <EvidenceInput kind="log" disabled={reading} setReading={setReading} onLoad={value => replace(value, true)} onError={setError} />
        <label>Log text
          <textarea aria-label="Log text" value={text} rows={4} disabled={reading} spellCheck={false} autoComplete="off"
            placeholder="2026-05-14T08:00:00Z INFO Started" onChange={event => replace(event.target.value)} />
        </label>
        <div className={s.actions}>
          <button type="button" disabled={reading} onClick={() => replace(sample, true)}>Load sample</button>
          <button type="button" disabled={reading} onClick={() => replace('', true)}>Clear log</button>
        </div>
        <p className={s.muted}>Up to 1 MiB and 10,000 lines. Include ISO time with seconds and Z or a UTC offset.</p>
        {(error || log.error) && <p role="alert" className={s.warn}>{error || log.error}</p>}
        <div className={s.fields}>
          <label>Severity
            <select value={filters.severity} onChange={event => update({ severity: event.target.value })}>
              <option value="">All levels</option>
              {levels.map(level => <option key={level}>{level}</option>)}
            </select>
          </label>
          <label>Sort order
            <select value={filters.sort} onChange={event => update({ sort: event.target.value })}>
              <option value="oldest">Oldest first</option><option value="newest">Newest first</option>
            </select>
          </label>
        </div>
        <label className={s.check}>
          <input type="checkbox" aria-label="Incident window" checked={filters.incident}
            onChange={event => update({ incident: event.target.checked })} />
          Incident window · Include both endpoints
        </label>
        <div className={e.dates}>
          <label>From UTC
            <input type="datetime-local" aria-label="From UTC" step={1} value={filters.from}
              onChange={event => update({ from: event.target.value })} />
          </label>
          <label>{filters.incident ? 'Through UTC' : 'Before UTC'}
            <input type="datetime-local" aria-label={filters.incident ? 'Through UTC' : 'Before UTC'} step={1} value={filters.before}
              onChange={event => update({ before: event.target.value })} />
          </label>
        </div>
        {!validRange && <p role="alert" className={s.warn}>
          {filters.incident ? 'The end cannot be earlier than the start.' : 'The end time must be later than the start.'}
        </p>}
      </section>
      <section className={s.panel} data-result>
        <div className={s.toolbar}>
          <h2 aria-live="polite">{filtered.length} of {log.events.length} events</h2>
          <span className={log.invalid.length ? s.warn : s.good}>{log.invalid.length} invalid {log.invalid.length === 1 ? 'line' : 'lines'}</span>
        </div>
        {filters.incident && validRange && <div className={s.note}>
          <strong role="status">{earlier} before · {filtered.length} inside · {later} after</strong>
          <p>Counts follow the search and severity filters. Only events inside the window are exported.</p>
        </div>}
        {log.invalid.length > 0 && <p className={s.muted}>Skipped lines {log.invalid.slice(0, 10).join(', ')}{log.invalid.length > 10 ? '…' : ''}</p>}
        {filtered.length > 0 && <Timeline events={filtered} />}
        <input type="search" aria-label="Search events" placeholder="Search events" value={filters.query}
          onChange={event => update({ query: event.target.value })} />
        <div className={s.actions}>
          <button type="button" className={s.primary} disabled={!filtered.length || reading || !!error} onClick={download}>Export filtered</button>
          <button type="button" onClick={() => update(defaults)}>Clear filters</button>
        </div>
        {!visible.length ? <p className={s.muted}>{log.events.length ? 'No events match these filters.' : 'Add timestamped log lines to begin.'}</p> : (
          <ol key={page} className={e.events} aria-label="Filtered events" tabIndex={0}>
            {visible.map(item => (
              <li key={item.line} data-level={item.level}>
                <div className={s.toolbar}>
                  <time className={s.mono} dateTime={item.iso}>{item.iso}</time>
                  <span className={s.muted}>Line {item.line}</span>
                </div>
                <bdi>{item.message}</bdi>
              </li>
            ))}
          </ol>
        )}
        {filtered.length > pageSize && (
          <div className={s.toolbar}>
            <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {Math.ceil(filtered.length / pageSize)}</span>
            <button type="button" disabled={(page + 1) * pageSize >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
    </div>
  );
}
