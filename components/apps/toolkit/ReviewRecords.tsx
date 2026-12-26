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

// Earlier release of the same fictional inventory. Each changed field gets its
// own row so a license review never conflates changes to the package version.
const priorRelease: Record<string, { version?: string; license?: string }> = {
  'atlas-layout': { version: '3.0.4' },
  'folio-index': { version: '1.9.1', license: 'MIT' },
  'ribbon-export': { license: 'BSD-3-Clause' },
};

type Job = [time: string, job: string, seconds: number, exit: number, result: string];
const jobs: Job[] = [
  ['14:15', 'catalog-index', 72, 0, 'Indexed'],
  ['14:00', 'media-sync', 186, 2, 'Missing input'],
  ['13:15', 'catalog-index', 91, 0, 'Indexed'],
  ['13:00', 'media-sync', 94, 0, 'Synced'],
  ['12:40', 'report-rollup', 51, 0, 'Published'],
  ['12:15', 'catalog-index', 67, 0, 'Indexed'],
  ['12:00', 'media-sync', 90, 0, 'Synced'],
  ['11:40', 'report-rollup', 120, 1, 'Time limit'],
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
  const [compare, setCompare] = useState(false);
  const [change, setChange] = useState('');
  const inventory = local ?? sampleInventory;
  const licenses = Array.from(new Set(inventory.flatMap(row => row[2]))).sort();
  const columns = compare ? ['Package', 'Change', 'Previous', 'Current'] : ['Package', 'Version', 'License', local ? 'Type' : 'Use'];
  const [term, setTerm] = useState('');
  const [license, setLicense] = useState('');
  const matches = inventory.filter(row =>
    (!license || row[2].includes(license)) && row.join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  const licenseCount = new Set(matches.flatMap(row => row[2])).size;
  const changes = compare ? matches.flatMap(([name, version, ids]) => {
    const previous = priorRelease[name];
    const fields: string[][] = [];
    if (previous?.version && previous.version !== version) fields.push([name, 'Version', previous.version, version]);
    if (previous?.license && previous.license !== ids.join(' / ')) fields.push([name, 'License', previous.license, ids.join(' / ')]);
    return fields;
  }) : [];
  const rows = compare ? changes.filter(row => !change || change === row[1]) :
    matches.map(([name, version, ids, type]) => [name, version, ids.join(' / '), type]);
  const csv = [columns, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  return (
    <section className={s.panel}>
      <ReviewImportPanel imported={Boolean(local)} apply={text => {
        setLocal(text === null ? null : parseBom(text));
        setCompare(false);
        setTerm('');
        setLicense('');
      }}>
        <button type="button" aria-pressed={compare} onClick={() => {
          setCompare(!compare); setChange(''); setTerm(''); setLicense('');
        }}>Compare releases</button>
      </ReviewImportPanel>
      <div className={s.fields}>
        <label>Find components
          <input aria-label="Find components" type="search" placeholder="Package, version or use"
            value={term} onChange={e => setTerm(e.target.value)} />
        </label>
        {compare ? <label>Change type
          <select aria-label="Change type" value={change} onChange={e => setChange(e.target.value)}>
            <option value="">All changes</option>
            <option value="Version">Version changes</option>
            <option value="License">License changes</option>
          </select>
        </label> : <label>License
          <select aria-label="License" value={license} onChange={e => setLicense(e.target.value)}>
            <option value="">All licenses</option>
            {licenses.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>}
      </div>
      <div className={s.toolbar + ' ' + c.summary}>
        {compare ? <span role="status">{rows.length} changes shown · {new Set(rows.map(row => row[0])).size} packages</span> :
          <span role="status">{matches.length} of {inventory.length} {inventory.length === 1 ? 'package' : 'packages'} · {licenseCount} {licenseCount === 1 ? 'license' : 'licenses'}</span>}
        {rows.length > 0 && (
          <a className={s.primary + ' ' + c.download} download={compare ? 'release-changes.csv' : local ? 'components.csv' : 'sample-components.csv'}
            href={'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)}>Export CSV</a>
        )}
      </div>
      {rows.length > 0 ? <RecordTable headings={columns} rows={rows} /> :
        <Empty clear={() => { setTerm(''); setLicense(''); setChange(''); }} />}
    </section>
  );
}

export function JobJournal() {
  const [units, setUnits] = useState<ReturnType<typeof parseJournal> | null>(null);
  const [group, setGroup] = useState(false);
  const [term, setTerm] = useState('');
  const [result, setResult] = useState('');
  const matches = jobs.filter(row => {
    const outcome = row[3] === 0 ? 'success' : 'failed';
    return (!result || outcome === result) && row.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  });
  const seconds = matches.reduce((sum, row) => sum + row[2], 0);
  const grouped = Array.from(new Set(jobs.map(row => row[1]))).map(name => {
    const history = jobs.filter(row => row[1] === name).reverse();
    const firstFailure = history.find(row => row[3] !== 0);
    const final = history[history.length - 1];
    const outcome = final[3] ? 'failed' : firstFailure ? 'recovered' : 'success';
    return { name, history, firstFailure, final, outcome };
  }).filter(job => (!result || result === job.outcome) &&
    job.history.some(row => row.join(' ').toLowerCase().includes(term.trim().toLowerCase())));
  return (
    <section className={s.panel}>
      <ReviewImportPanel journal imported={Boolean(units)} apply={text => {
        setUnits(text === null ? null : parseJournal(text));
        setGroup(false);
        setTerm('');
        setResult('');
      }}>
        <button type="button" aria-pressed={group} onClick={() => { setGroup(!group); setResult(''); }}>
          Group retries
        </button>
      </ReviewImportPanel>
      {units ? <UnitSummary units={units} /> : <>
      <div className={s.fields}>
        <label>Search job history
          <input aria-label="Search job history" type="search" placeholder="Job, start time or result"
            value={term} onChange={e => setTerm(e.target.value)} />
        </label>
        <label>Outcome
          <select aria-label="Outcome" value={result} onChange={e => setResult(e.target.value)}>
            <option value="">{group ? 'All jobs' : 'All runs'}</option>
            <option value="success">Completed</option>
            <option value="failed">Failed</option>
            {group && <option value="recovered">Recovered</option>}
          </select>
        </label>
      </div>
      {group ? <>
        <p role="status">{grouped.length} {grouped.length === 1 ? 'job' : 'jobs'} · {grouped.filter(row => row.outcome === 'recovered').length} recovered · 18 May UTC</p>
        {grouped.length ? <RecordTable headings={['Job', 'Runs', 'First failure', 'Final result', 'Outcome']}
          rows={grouped.map(({ name, history, firstFailure, final, outcome }) => [
            name, history.length, firstFailure ? firstFailure[0] + ' · ' + firstFailure[4] : 'None',
            final[0] + ' · ' + final[4], <span key="state" className={outcome === 'failed' ? s.warn : s.good}>
              {outcome === 'success' ? 'Completed' : outcome === 'failed' ? 'Failed' : 'Recovered'}
            </span>,
          ])} /> : <Empty clear={() => { setTerm(''); setResult(''); }} />}
        <p className={s.muted}>All attempts for one job are grouped together. Recovered means the final run succeeded after a failure.</p>
      </> : <>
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

function inspectSequence(value: string, first: string, last: string) {
  if (value.length > 80000) return { error: 'Use at most 80,000 characters per review.' };
  const tokens = value.split(/[\s,]+/).filter(Boolean);
  if (!tokens.length && !(first && last)) return { error: 'Enter event IDs separated by commas, spaces or line breaks.' };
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
  if ([first, last].some(n => n && (!/^\d+$/.test(n) || !Number.isSafeInteger(Number(n))))) {
    return { error: 'Use nonnegative whole numbers for the expected bounds.' };
  }
  const low = first ? Number(first) : sorted[0];
  const high = last ? Number(last) : sorted[sorted.length - 1];
  if (low > high) return { error: 'The expected first ID must be at or below the last ID.' };
  if (low > sorted[0] || high < sorted[sorted.length - 1]) return { error: 'Some event IDs fall outside the expected range.' };
  const ranges: string[] = [];
  const repeats: string[] = [];
  let missing = 0;
  function gap(start: number, end: number) {
    if (end < start) return;
    missing += end - start + 1;
    ranges.push(start === end ? String(start) : start + '–' + end);
  }
  let next = low;
  sorted.forEach(id => {
    const count = counts.get(id)!;
    if (count > 1) repeats.push(id + ' × ' + count);
    gap(next, id - 1);
    next = id + 1;
  });
  gap(next, high);
  return { ranges, repeats, missing, total: tokens.length, unique: sorted.length };
}

const example = '801 802 803 805 806 806\n810 811 812 812 813 814';

export function EventGaps() {
  const [text, setText] = useState(example);
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const result = inspectSequence(text, first, last);
  function replace(value: string) {
    setText(value); setFirst(''); setLast('');
  }
  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <label>Event IDs
          <textarea aria-label="Event IDs" className={s.mono} value={text} rows={4} spellCheck={false}
            aria-invalid={'error' in result && Boolean(text.trim())} onChange={e => setText(e.target.value)} />
        </label>
        <p className={s.muted}>Separate up to 4,000 numeric IDs with spaces, commas or new lines. Order does not matter.</p>
        <div className={s.fields}>
          <label>Expected first ID<input aria-label="Expected first ID" inputMode="numeric" placeholder="Optional" value={first} onChange={e => setFirst(e.target.value)} /></label>
          <label>Expected last ID<input aria-label="Expected last ID" inputMode="numeric" placeholder="Optional" value={last} onChange={e => setLast(e.target.value)} /></label>
        </div>
        <div className={s.actions}>
          <button type="button" onClick={() => replace(example)}>Load example</button>
          <button type="button" onClick={() => replace('')}>Clear</button>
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
          <p className={s.muted}>Expected bounds are inclusive. Empty bounds use the smallest and largest recorded IDs.</p>
        </>}
      </section>
    </div>
  );
}
