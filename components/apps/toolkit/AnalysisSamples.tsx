import React, { useState } from 'react';
import s from './Toolkit.module.css';
import CaptureImport, { type Frame } from './CaptureImport';
import a from './Analysis.module.css';

function Bar({ percent, start = 0, warning = false }: { percent: number; start?: number; warning?: boolean }) {
  return (
    <span className={a.track} aria-hidden="true">
      <span className={warning ? a.warning : undefined} style={{ width: percent + '%', marginLeft: start + '%' }} />
    </span>
  );
}

const volumes = [
  { mount: '/home', capacity: 128, folders: { Projects: 40, Videos: 24, Downloads: 16, Pictures: 12, Documents: 4 } },
  { mount: '/', capacity: 64, folders: { usr: 20, var: 14, opt: 8, srv: 6, boot: 2 } },
  { mount: '/media/archive', capacity: 256, folders: { Snapshots: 92, Footage: 86, Exports: 47 } },
];

export function StorageMap() {
  const [volumeIndex, setVolumeIndex] = useState(0);
  const [query, setQuery] = useState('');
  const { mount, capacity, folders } = volumes[volumeIndex];
  const directories = Object.entries(folders).map(([name, size]) => ({
    path: (mount === '/' ? '' : mount) + '/' + name, size: Number(size),
  }));
  const used = directories.reduce((total, entry) => total + entry.size, 0);
  const results = directories.filter(entry => entry.path.toLowerCase().includes(query.trim().toLowerCase()));
  const percent = 100 * used / capacity;
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Sample volume
          <select value={volumeIndex} onChange={event => { setVolumeIndex(Number(event.target.value)); setQuery(''); }}>
            {volumes.map((volume, index) => <option key={volume.mount} value={index}>{volume.mount}</option>)}
          </select>
        </label>
        <div className={a.capacity}>
          <div className={a.ring} style={{ background: 'conic-gradient(#57deff ' + percent + '%, #233852 0)' }}>
            <span>{percent.toFixed(1)}%<small>used</small></span>
          </div>
          <div>
            <p className={s.metric}>{capacity - used} GiB free</p>
            <p className={s.muted}>{used} of {capacity} GiB used</p>
          </div>
        </div>
        <p className={s.note}>Each bar shows a directory’s share of the full volume. Filtering leaves the volume totals unchanged.</p>
      </section>
      <section className={s.panel}>
        <label>Filter directories
          <input type="search" aria-label="Filter directories" placeholder="Directory or path" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <div className={a.rows}>
          {results.map(({ path, size }) => (
            <div className={a.row} key={path}>
              <span className={a.pair}><span className={s.mono}>{path}</span><strong>{size} GiB</strong></span>
              <Bar percent={100 * size / capacity} />
            </div>
          ))}
        </div>
        <p role="status" className={s.muted}>
          {results.length ? results.reduce((total, entry) => total + entry.size, 0) + ' GiB shown' : 'No directories match.'}
        </p>
      </section>
    </div>
  );
}

// Minutes after midnight on one fictional workday. Adjacent sessions do not overlap.
const accounts = [
  { name: 'Mira', sessions: [
    { device: 'Studio desktop', start: 480, end: 660 },
    { device: 'Meeting tablet', start: 630, end: 840 },
    { device: 'Travel laptop', start: 800, end: 945 },
    { device: 'Studio desktop', start: 960, end: 1060 },
  ] },
  { name: 'Ravi', sessions: [
    { device: 'Library desktop', start: 495, end: 660 },
    { device: 'Travel laptop', start: 660, end: 805 },
    { device: 'Reading tablet', start: 925, end: 1005 },
  ] },
];

const hhmm = (minutes: number) => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');

export function SessionReview() {
  const [account, setAccount] = useState(0);
  const [overlapsOnly, setOverlapsOnly] = useState(false);
  const { sessions } = accounts[account];
  const overlaps = sessions.flatMap((first, i) => sessions.slice(i + 1).flatMap(second => {
    const start = Math.max(first.start, second.start);
    const end = Math.min(first.end, second.end);
    return end > start ? [{ first, second, start, end }] : [];
  }));
  const concurrent = (session: typeof sessions[number]) => overlaps.some(pair => pair.first === session || pair.second === session);
  const visible = overlapsOnly ? sessions.filter(concurrent) : sessions;
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Sample account
          <select value={account} onChange={event => setAccount(Number(event.target.value))}>
            {accounts.map((user, index) => <option key={user.name} value={index}>{user.name}</option>)}
          </select>
        </label>
        <div className={a.pair}><h2>Device timeline</h2><span className={s.muted}>08:00 – 18:00 UTC</span></div>
        <div className={a.rows}>
          {visible.map(item => (
            <div className={a.row} key={item.start}>
              <span className={a.pair}><span>{item.device}</span><span>{hhmm(item.start)} – {hhmm(item.end)}</span></span>
              <Bar start={(item.start - 480) / 6} percent={(item.end - item.start) / 6} warning={concurrent(item)} />
            </div>
          ))}
          {!visible.length && <p>No simultaneous sessions.</p>}
        </div>
        <label className={s.check}>
          <input type="checkbox" aria-label="Only overlapping sessions" checked={overlapsOnly} onChange={event => setOverlapsOnly(event.target.checked)} />
          Only overlapping sessions
        </label>
      </section>
      <section className={s.panel}>
        <h2 aria-live="polite">{overlaps.length} overlapping pairs</h2>
        {overlaps.map(({ first, second, start, end }) => (
          <div key={start} className={s.note}>
            <div className={a.pair}><strong>{hhmm(start)} – {hhmm(end)} UTC</strong><span className={s.warn}>{end - start} min</span></div>
            <p>{first.device} and {second.device}</p>
          </div>
        ))}
        {!overlaps.length && <p className={s.good}>Each session ends before or when the next one starts.</p>}
        <p className={s.muted}>One person can use two devices at once. Check the handoff times before drawing conclusions.</p>
      </section>
    </div>
  );
}

// Fictional frame metadata only. Each row contains minute, protocol and byte length.
const frames: [number, string, number][] = [
  [0, 'DNS', 68], [0, 'DNS', 134], [0, 'TLS', 512], [0, 'TLS', 1200], [0, 'NTP', 90],
  [1, 'QUIC', 1280], [1, 'TLS', 840], [1, 'QUIC', 764], [1, 'DNS', 72], [1, 'QUIC', 1280],
  [2, 'NTP', 90], [2, 'NTP', 90], [2, 'DNS', 120], [2, 'QUIC', 990], [2, 'TLS', 612],
];

export function CaptureStats() {
  const [data, setData] = useState<Frame[] | null>(null);
  const [minute, setMinute] = useState('all');
  const [metric, setMetric] = useState<'bytes' | 'packets'>('bytes');
  const [protocol, setProtocol] = useState('');
  const sample = data ?? frames.filter(([time]) => minute === 'all' || time === Number(minute));
  const bytes = sample.reduce((sum, frame) => sum + frame[2], 0);
  const groups = new Map<string, {name: string; packets: number; bytes: number}>();
  for (const [, name, length] of sample) {
    const row = groups.get(name) ?? { name, packets: 0, bytes: 0 };
    row.packets++;
    row.bytes += length;
    groups.set(name, row);
  }
  const totals = Array.from(groups.values()).sort((left, right) => right[metric] - left[metric]);
  const selected = totals.find(item => item.name === protocol) ?? totals[0];
  const sizes = sample.filter(frame => frame[1] === selected.name).map(frame => frame[2]);
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <CaptureImport active={!!data} onLoad={next => {
          setData(next); setMinute('all'); setProtocol('');
        }} />
        <div className={data ? s.stack : s.fields}>
          {!data && <label>Sample minute
            <select value={minute} onChange={event => { setMinute(event.target.value); setProtocol(''); }}>
              <option value="all">All three</option>
              {[0, 1, 2].map(value => <option key={value} value={value}>12:0{value} UTC</option>)}
            </select>
          </label>}
          <label>Rank by
            <select value={metric} onChange={event => setMetric(event.target.value === 'packets' ? 'packets' : 'bytes')}>
              <option value="bytes">Bytes</option><option value="packets">Packets</option>
            </select>
          </label>
        </div>
        <div className={a.rows}>
          {totals.map(item => {
            const share = 100 * item[metric] / (metric === 'bytes' ? bytes : sample.length);
            return (
              <button type="button" key={item.name} className={a.row} aria-pressed={selected === item}
                onClick={() => setProtocol(item.name)}>
                <span className={a.pair}><strong>{item.name}</strong><span>{item[metric]} {item[metric] === 1 ? metric.slice(0, -1) : metric} · {share.toFixed(1)}%</span></span>
                <Bar percent={share} />
              </button>
            );
          })}
        </div>
      </section>
      <section className={s.panel}>
        <p className={s.muted}>{data ? 'Import' : 'Sample'} total · {sample.length} packets · {bytes} bytes</p>
        <h2>{selected.name} summary</h2>
        <p className={s.metric}>{selected.bytes} bytes</p>
        <p>{selected.packets} {selected.packets === 1 ? 'packet' : 'packets'} · {(selected.bytes / selected.packets).toFixed(1)} bytes on average</p>
        <h2>Packet lengths in order{sizes.length > 24 ? ' · first 24' : ''}</h2>
        <div className={s.toolbar}>{sizes.slice(0, 24).map((size, index) => <span className={s.badge} key={index}>{size} B</span>)}</div>
        <p className={s.muted}>Select a protocol to inspect its share of the total. Packet count and byte volume can rank differently.</p>
      </section>
    </div>
  );
}

const resolvers = [
  { name: 'North', hours: [[18, 24, 22, 19, 21], [20, 31, 24, 22, 29], [80, null, 91, null, 67], [55, 43, null, 48, 41], [27, 20, 24, 28, 21], [20, 18, 25, 19, 23]] },
  { name: 'South', hours: [[33, 37, 36, 39, 40], [31, 30, 32, 29, 26], [35, 37, 31, 29, 40], [28, 30, 29, 32, 34], [null, null, null, null, null], [36, 30, 34, 29, 31]] },
];

function summarize(readings: (number | null)[]) {
  const successes = readings.filter((n): n is number => n !== null);
  return {
    rate: (100 * successes.length / readings.length).toFixed(1),
    failed: readings.length - successes.length,
    mean: successes.length ? Math.round(successes.reduce((sum, n) => sum + n, 0) / successes.length) : null,
  };
}

export function DnsHealth() {
  const [source, setSource] = useState(0);
  const [hour, setHour] = useState('all');
  const { hours } = resolvers[source];
  const readings = hour === 'all' ? hours.flat() : hours[Number(hour)];
  const stats = summarize(readings);
  return (
    <div className={s.columns}>
      <section className={s.panel}>
        <label>Sample resolver
          <select value={source} onChange={event => setSource(Number(event.target.value))}>
            {resolvers.map((resolver, index) => <option value={index} key={resolver.name}>{resolver.name}</option>)}
          </select>
        </label>
        <h2>Hourly reliability</h2>
        <div className={a.hours}>
          {hours.map((samples, index) => {
            const result = summarize(samples);
            const time = hhmm(480 + 60 * index);
            return (
              <button type="button" key={time} aria-pressed={hour === String(index)} onClick={() => setHour(String(index))}>
                <span>{time}</span>
                <span className={result.failed ? s.warn : s.good}>{result.rate}%</span>
                <Bar percent={Number(result.rate)} warning={result.failed > 0} />
              </button>
            );
          })}
        </div>
        <button type="button" aria-pressed={hour === 'all'} onClick={() => setHour('all')}>All hours</button>
      </section>
      <section className={s.panel}>
        <h2>{hour === 'all' ? '08:00 – 14:00' : hhmm(480 + 60 * Number(hour)) + ' – ' + hhmm(540 + 60 * Number(hour))} UTC</h2>
        <p role="status" className={s.metric}>{stats.rate}% success</p>
        <p className={stats.failed ? s.warn : s.good}>{stats.failed} of {readings.length} requests failed</p>
        <p>{stats.mean === null ? 'No latency data for this hour.' : stats.mean + ' ms mean response time'}</p>
        <p className={s.note}>Failures lower the success rate. Only completed responses contribute to latency.</p>
        {hour !== 'all' && <div className={s.toolbar}>{readings.map((value, index) => (
          <span className={s.badge} key={index}>{value === null ? 'Failed' : value + ' ms'}</span>
        ))}</div>}
      </section>
    </div>
  );
}
