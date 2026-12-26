import React, { useState } from 'react';
import { csvCell, parseBom, parseJournal, type PackageRow } from './ReviewImports';
import ReviewImportPanel from './ReviewImportPanel';
import s from './Toolkit.module.css';
import c from './ReviewTools.module.css';

const sampleInventory: PackageRow[] = [
  ['atlas-layout', '3.1.0', 'MIT', 'Runtime'],
  ['cobalt-icons', '2.2.1', 'CC-BY-4.0', 'Assets'],
  ['folio-index', '1.9.3', 'Apache-2.0', 'Runtime'],
  ['palette-core', '4.0.2', 'MIT', 'Runtime'],
  ['paper-schema', '1.2.0', 'BSD-3-Clause', 'Build'],
  ['ribbon-export', '2.3.1', 'Apache-2.0', 'Build'],
  ['studio-fixtures', '1.0.4', 'MIT', 'Tests'],
  ['tile-view', '3.4.2', 'BSD-3-Clause', 'Runtime'],
].map(([name, version, license, use]) => [name, version, [license], use]);

type Job = [time: string, job: string, seconds: number, exit: number, result: string];
const jobs: Job[] = [
  ['14:15', 'catalog-index', 72, 0, 'Indexed'],
  ['14:00', 'media-sync', 186, 2, 'Missing input'],
  ['13:15', 'catalog-index', 91, 0, 'Indexed'],
  ['13:00', 'media-sync', 94, 0, 'Synced'],
  ['12:40', 'report-rollup', 120, 1, 'Time limit'],
  ['12:15', 'catalog-index', 67, 0, 'Indexed'],
  ['12:00', 'media-sync', 90, 0, 'Synced'],
  ['11:40', 'report-rollup', 51, 0, 'Published'],
];

const duration = (seconds: number) => Math.floor(seconds / 60) + 'm ' + String(seconds % 60).padStart(2, '0') + 's';

function RecordTable({ headings, rows }: { headings: string[]; rows: React.ReactNode[][] }) {
  return (
    <table className={s.table + ' ' + c.records}>
      <thead><tr>{headings.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => (
        <tr key={i}>{row.map((cell, col) => (
          <td key={headings[col]} data-column={headings[col]}>{cell}</td>
        ))}</tr>
      ))}</tbody>
    </table>
  );
}

function Empty({ clear }: { clear: () => void }) {
  return (
    <div className={s.note}>
      <p>No matching records. Try a shorter search or a different filter.</p>
      <button type="button" onClick={clear}>Clear filters</button>
    </div>
  );
}

export function ComponentLedger() {
  const [local, setLocal] = useState<PackageRow[] | null>(null);
  const inventory = local ?? sampleInventory;
  const licenses = Array.from(new Set(inventory.flatMap(row => row[2]))).sort();
  const columns = ['Package', 'Version', 'License', local ? 'Type' : 'Use'];
  const [term, setTerm] = useState('');
  const [license, setLicense] = useState('');
  const matches = inventory.filter(row =>
    (!license || row[2].includes(license)) && row.join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  const licenseCount = new Set(matches.flatMap(row => row[2])).size;
  const rows = matches.map(([name, version, ids, type]) => [name, version, ids.join(' / '), type]);
  const csv = [columns, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  return (
    <section className={s.panel}>
      <ReviewImportPanel imported={Boolean(local)} apply={text => {
        setLocal(text === null ? null : parseBom(text));
        setTerm('');
        setLicense('');
      }} />
      <div className={s.fields}>
        <label>Find components
          <input aria-label="Find components" type="search" placeholder="Package, version or use"
            value={term} onChange={e => setTerm(e.target.value)} />
        </label>
        <label>License
          <select aria-label="License" value={license} onChange={e => setLicense(e.target.value)}>
            <option value="">All licenses</option>
            {licenses.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      <div className={s.toolbar + ' ' + c.summary}>
        <span role="status">{matches.length} of {inventory.length} {inventory.length === 1 ? 'package' : 'packages'} · {licenseCount} {licenseCount === 1 ? 'license' : 'licenses'}</span>
        {matches.length > 0 && (
          <a className={s.primary + ' ' + c.download} download={local ? 'components.csv' : 'sample-components.csv'}
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}>Export CSV</a>
        )}
      </div>
      {matches.length > 0 ? <RecordTable headings={columns} rows={rows} /> :
        <Empty clear={() => { setTerm(''); setLicense(''); }} />}
    </section>
  );
}

export function JobJournal() {
  const [units, setUnits] = useState<ReturnType<typeof parseJournal> | null>(null);
  const [term, setTerm] = useState('');
  const [result, setResult] = useState('');
  const matches = jobs.filter(row => {
    const outcome = row[3] === 0 ? 'success' : 'failed';
    return (!result || outcome === result) && row.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  });
  const seconds = matches.reduce((sum, row) => sum + row[2], 0);
  return (
    <section className={s.panel}>
      <ReviewImportPanel journal imported={Boolean(units)} apply={text => {
        setUnits(text === null ? null : parseJournal(text));
        setTerm('');
        setResult('');
      }} />
      {units ? <UnitSummary units={units} /> : <>
      <div className={s.fields}>
        <label>Search job history
          <input aria-label="Search job history" type="search" placeholder="Job, start time or result"
            value={term} onChange={e => setTerm(e.target.value)} />
        </label>
        <label>Outcome
          <select aria-label="Outcome" value={result} onChange={e => setResult(e.target.value)}>
            <option value="">All runs</option>
            <option value="success">Completed</option>
            <option value="failed">Failed</option>
          </select>
        </label>
      </div>
      <div className={s.toolbar + ' ' + c.summary}>
        <span role="status">{matches.length} {matches.length === 1 ? 'run' : 'runs'} · {matches.filter(row => row[3] !== 0).length} failed · {duration(seconds)} total</span>
        <span className={s.muted}>18 May · UTC</span>
      </div>
      {matches.length ? <RecordTable headings={['Start', 'Job', 'Duration', 'Exit', 'Result']}
        rows={matches.map(([time, name, elapsed, exit, resultText]) => [
          time, name, duration(elapsed), <span key="exit" className={exit ? s.warn : s.good}>{exit}</span>,
          <span key="result" className={exit ? s.warn : s.good}>{resultText}</span>,
        ])} /> : <Empty clear={() => { setTerm(''); setResult(''); }} />}
      </>}
    </section>
  );
}

function UnitSummary({ units }: { units: ReturnType<typeof parseJournal> }) {
  const [onlyErrors, setOnlyErrors] = useState(false);
  const filtered = units.filter(unit => !onlyErrors || unit.errors);
  const counts = filtered.reduce((acc, row) => ({
    events: acc.events + row.events, errors: acc.errors + row.errors,
    warnings: acc.warnings + row.warnings, unknown: acc.unknown + row.unknown,
  }), { events: 0, errors: 0, warnings: 0, unknown: 0 });
  const quantity = (n: number, unit: string) => n + ' ' + unit + (n === 1 ? '' : 's');
  return <>
    <div className={s.toolbar}>
      <strong role="status">{quantity(counts.events, 'event')} · {quantity(counts.errors, 'error')} · {quantity(counts.warnings, 'warning')}</strong>
      <label className={s.check}>
        <input type="checkbox" checked={onlyErrors} aria-label="Units with errors"
          onChange={e => setOnlyErrors(e.target.checked)} />
        Units with errors
      </label>
    </div>
    {filtered.length ? <RecordTable headings={['Unit', 'Events', 'Errors', 'Warnings', 'Latest UTC']}
      rows={filtered.map(row => [row.name, row.events, row.errors, row.warnings,
        row.latest === null ? 'Unknown' : new Date(row.latest).toISOString().slice(0, 19).replace('T', ' ')])} /> :
      <p>No units with errors. Clear the filter to see all units.</p>}
    <p className={s.muted}>Priorities 0–3 count as errors and 4 as a warning. Missing priority · {quantity(counts.unknown, 'event')}.</p>
  </>;
}

function inspectSequence(value: string) {
  if (value.length > 80000) return { error: 'Use at most 80,000 characters per review.' };
  const tokens = value.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length) return { error: 'Enter event IDs separated by commas, spaces or line breaks.' };
  if (tokens.length > 4000) return { error: 'Use at most 4,000 events per review.' };
  const counts = new Map<number, number>();
  for (const [index, token] of tokens.entries()) {
    if (!/^\d+$/.test(token) || !Number.isSafeInteger(Number(token))) {
      return { error: 'Item ' + (index + 1) + ' must be a whole number from 0 to 9007199254740991.' };
    }
    const id = Number(token);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const sorted = Array.from(counts.keys()).sort((a, b) => a - b);
  const ranges: string[] = [];
  const repeats: string[] = [];
  let missing = 0;
  sorted.forEach((id, i) => {
    const count = counts.get(id)!;
    if (count > 1) repeats.push(id + ' × ' + count);
    if (i === 0) return;
    const start = sorted[i - 1] + 1;
    const end = id - 1;
    if (end < start) return;
    missing += end - start + 1;
    ranges.push(start === end ? String(start) : start + '–' + end);
  });
  return { ranges, repeats, missing, total: tokens.length, unique: sorted.length };
}

const example = '801 802 803 805 806 806\n810 811 812 812 813 814';

export function EventGaps() {
  const [text, setText] = useState(example);
  const result = inspectSequence(text);
  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <label>Event IDs
          <textarea aria-label="Event IDs" className={s.mono} value={text} rows={6} spellCheck={false}
            aria-invalid={'error' in result && Boolean(text.trim())} onChange={e => setText(e.target.value)} />
        </label>
        <p className={s.muted}>Separate up to 4,000 numeric IDs with spaces, commas or new lines. Order does not matter.</p>
        <div className={s.actions}>
          <button type="button" onClick={() => setText(example)}>Load example</button>
          <button type="button" onClick={() => setText('')}>Clear</button>
        </div>
      </section>
      <section className={s.panel + ' ' + s.stack}>
        <h2>Sequence review</h2>
        {'error' in result ? <p role="status" className={s.warn}>{result.error}</p> : <>
          <p role="status">{result.total} {result.total === 1 ? 'entry' : 'entries'} · {result.unique} unique · {result.missing} missing</p>
          <div className={s.note}><h3>Missing IDs</h3>
            <p className={s.mono}>{result.ranges.join(', ') || 'No gaps'}</p>
          </div>
          <div className={s.note}><h3>Repeated IDs</h3>
            <p className={s.mono}>{result.repeats.join(', ') || 'No repeats'}</p>
          </div>
          <p className={s.muted}>Only gaps between the smallest and largest IDs count. Check the collection window before labeling a record lost.</p>
        </>}
      </section>
    </div>
  );
}
