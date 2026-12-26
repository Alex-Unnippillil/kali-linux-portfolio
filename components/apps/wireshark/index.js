import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parsePcap } from '../../../utils/pcap';
import { displayPredicate, getRowColor, protocolName } from './utils';
import { Bytes, Details, layersFor } from './Inspection';
import { MenuBar, Popup, Splitter, Icon } from './Controls';
import Waterfall from './Waterfall';
import BurstChart from './BurstChart';
import ColorRuleEditor from '../../../apps/wireshark/components/ColorRuleEditor';
import FlowGraph from '../../../apps/wireshark/components/FlowGraph';
import s from './Viewer.module.css';

const columns = ['No.', 'Time', 'Source', 'Destination', 'Protocol', 'Length', 'Info'];
const examples = [
  'tcp',
  'udp',
  'dns',
  'http',
  'tcp.port == 80',
  'udp.port == 53',
  'frame.len > 100',
  'ip.addr == 192.0.2.10 && tcp',
];
function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function displayTime(p, start) {
  return (Number(p.timestamp) - start).toFixed(6);
}
const values = (p, start) => [p.number, displayTime(p, start), p.src, p.dest, p.label, p.len, p.info];
function exportRows(rows, start) {
  const csv = [columns, ...rows.map((p) => values(p, start))]
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          return '"' + (/^\s*[=+\-@]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
  download(csv, 'displayed-packets.csv', 'text/csv;charset=utf-8');
}

function Table({ rows, current, choose, start, sort, arrange, rules, colors, plain, font, marked }) {
  const scroller = useRef(null);
  const [scroll, setScroll] = useState(0);
  const rowH = font + 7;
  const index = rows.indexOf(current);
  useEffect(() => {
    const el = scroller.current;
    if (index < 0 || !el) return;
    const y = index * rowH;
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + rowH + 26 > el.scrollTop + el.clientHeight)
      el.scrollTop = Math.max(0, y + rowH + 26 - el.clientHeight);
    setScroll(el.scrollTop);
  }, [index, rowH]);
  const from = Math.max(0, Math.min(rows.length - 200, Math.floor(scroll / rowH) - 24));
  const keys = (e) => {
    if (e.target !== e.currentTarget) return;
    const page = Math.max(1, Math.floor((e.currentTarget.clientHeight - 22) / rowH));
    const keys = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      PageDown: index + page,
      PageUp: index - page,
      Home: 0,
      End: rows.length - 1,
    };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      e.stopPropagation();
      choose(rows[Math.max(0, Math.min(rows.length - 1, keys[e.key]))]);
    }
  };
  return (
    <div
      ref={scroller}
      className={s.grid}
      role="region"
      aria-label="Packet list"
      tabIndex={0}
      onKeyDown={keys}
      onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
    >
      <table aria-label="Packets" aria-rowcount={rows.length + 1} style={{ '--line': rowH + 'px' }}>
        <colgroup>
          {[6, 9, 14, 14, 8, 7].map((n, i) => (
            <col key={i} style={{ width: n + '%' }} />
          ))}
          <col />
          {plain && <col />}
        </colgroup>
        <thead>
          <tr>
            {columns.map((name, i) => (
              <th
                scope="col"
                key={name}
                aria-sort={sort.col === i ? (sort.order === 1 ? 'ascending' : 'descending') : 'none'}
              >
                <button onClick={() => arrange({ col: i, order: sort.col === i ? -sort.order : 1 })}>
                  {name}
                  {sort.col === i ? (sort.order === 1 ? ' ▴' : ' ▾') : ''}
                </button>
              </th>
            ))}
            {plain && <th>Plaintext sample</th>}
          </tr>
        </thead>
        <tbody>
          {from > 0 && <tr aria-hidden="true" style={{ height: from * rowH }} />}
          {rows.slice(from, from + 200).map((p, i) => (
            <tr
              key={p.number}
              aria-rowindex={from + i + 2}
              aria-selected={current === p}
              data-proto={marked.includes(p.number) ? 'Marked' : colors ? p.label : ''}
              className={colors ? getRowColor(p, rules) : undefined}
              onClick={() => {
                scroller.current.focus({ preventScroll: true });
                choose(p);
              }}
            >
              {values(p, start).map((v, j) => (
                <td key={j} title={String(v)}>
                  {v}
                </td>
              ))}
              {plain && <td>{p.plaintext}</td>}
            </tr>
          ))}
          {from + 200 < rows.length && (
            <tr aria-hidden="true" style={{ height: (rows.length - from - 200) * rowH }} />
          )}
        </tbody>
      </table>
    </div>
  );
}

function TrafficGraph({ rows, rules }) {
  const [offset, setOffset] = useState(0);
  const [interval, setIntervalSize] = useState(100);
  const minutes = useMemo(() => {
    const bins = new Map();
    if (rows.length) {
      let start = Infinity;
      for (const packet of rows) start = Math.min(start, Number(packet.timestamp));
      for (const packet of rows) {
        const bin = Math.floor(
          Math.round((Number(packet.timestamp) - start) * 1000000) / (interval * 1000),
        );
        bins.set(bin, (bins.get(bin) || 0) + 1);
      }
    }
    return Array.from(bins, ([minute, count]) => ({ minute, count })).sort((a, b) => a.minute - b.minute);
  }, [rows, interval]);
  const from = Math.min(offset, Math.max(0, rows.length - 1));
  return (
    <>
      <p>Packet order · drag the slider to inspect the next group of frames.</p>
      <Waterfall
        packets={rows.slice(from, from + 52)}
        viewIndex={0}
        colorRules={rules}
        prefersReducedMotion
      />
      <label>
        From displayed packet {from + 1}
        <input
          aria-label="First displayed packet"
          type="range"
          min="0"
          max={Math.max(0, rows.length - 1)}
          value={from}
          onChange={(e) => setOffset(+e.target.value)}
        />
      </label>
      <p>
        <label>
          Interval
          <select
            value={interval}
            aria-label="Traffic interval"
            onChange={(e) => setIntervalSize(+e.target.value)}
          >
            {[10, 100, 1000, 60000].map((ms) => (
              <option value={ms} key={ms}>
                {ms} ms
              </option>
            ))}
          </select>
        </label>
      </p>
      <BurstChart minutes={minutes.slice(0, 200)} interval={interval} />
      <p>
        First {Math.min(minutes.length, 200)} non-empty intervals, relative to the first displayed time.
      </p>
      <details>
        <summary>Packet counts</summary>
        {minutes.slice(0, 200).map((b) => (
          <div key={b.minute}>
            {b.minute * interval} ms · {b.count} packets
          </div>
        ))}
      </details>
    </>
  );
}

function Statistics({ rows, total, focus }) {
  const hosts = new Map(),
    protocols = new Map();
  for (const p of rows) {
    for (const addr of [p.src, p.dest]) if (addr) hosts.set(addr, (hosts.get(addr) || 0) + 1);
    protocols.set(p.label, (protocols.get(p.label) || 0) + 1);
  }
  return (
    <div className={s.stats}>
      <p>
        Unique hosts: {hosts.size} · Displayed: {rows.length} / {total}
      </p>
      {[...protocols].map(([label, count]) => (
        <div key={label}>
          {label}
          <meter max={rows.length} value={count} />
          {count}
        </div>
      ))}
      <h3>Endpoints by packet count</h3>
      {[...hosts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([ip, n]) => (
          <button key={ip} aria-label={'Focus host ' + ip} onClick={() => focus(ip)}>
            {ip} · {n}
          </button>
        ))}
    </div>
  );
}

/** Inspect a supplied teaching trace or a bounded local capture. No network interface is accessed. */
export default function WiresharkApp({ initialPackets = undefined }) {
  const [trace, setTrace] = useState(() => ({
    name: initialPackets ? 'Training data' : 'http.pcap',
    packets: (initialPackets || []).map((p, i) => ({
      data: new Uint8Array(),
      len: 0,
      ...p,
      number: i + 1,
      label: p.label || protocolName(p.protocol),
    })),
  }));
  const { packets, name, buffer } = trace;
  const [error, report] = useState(''),
    [loading, load] = useState(!initialPackets);
  const [filter, setFilter] = useState(''),
    [rules, updateRules] = useState([]),
    [plain, setPlain] = useState(false);
  const [sort, arrange] = useState({ col: 0, order: 1 }),
    [selection, select] = useState(1);
  const [panel, show] = useState(''),
    [font, zoom] = useState(14),
    [colors, colorize] = useState(true);
  const [expanded, expand] = useState({ tcp: true, udp: true }),
    [fieldKey, setField] = useState(null);
  const [top, setTop] = useState(46),
    [bottom, setBottom] = useState(77);
  const [playing, replay] = useState(false),
    [marked, mark] = useState([]);
  const [preset, save] = useState([]);
  const file = useRef(null),
    search = useRef(null),
    request = useRef(null),
    anchor = useRef(null);
  const setSearch = useCallback((text) => {
    setField(null);
    setFilter(text);
    try {
      if (text) window.localStorage.setItem('wireshark-filter', text);
      else window.localStorage.removeItem('wireshark-filter');
    } catch {}
  }, []);
  const open = useCallback(
    async (source, initial = false) => {
      const turn = {};
      request.current = turn;
      load(true);
      report('');
      show('');
      replay(false);
      try {
        const local = typeof source !== 'string';
        if (local && source.size > 16 * 1024 * 1024) throw new Error('Choose a capture up to 16 MiB.');
        const input = local ? source : await fetch('/samples/wireshark/' + source);
        if (!local && !input.ok) throw new Error('Sample unavailable. Try opening a local file.');
        const bytes = await input.arrayBuffer();
        if (turn !== request.current) return;
        const parsed = parsePcap(bytes);
        setTrace({ name: local ? source.name : source, packets: parsed, buffer: bytes });
        select(initial ? 6 : 1);
        setField(initial ? 'tcp.ack_raw' : null);
        arrange({ col: 0, order: 1 });
        mark([]);
        setPlain(false);
        if (!initial) setSearch('');
      } catch (e) {
        if (turn === request.current) report(e.message || 'Unable to read capture.');
      } finally {
        if (turn === request.current) load(false);
      }
    },
    [setSearch],
  );
  useEffect(() => {
    if (!initialPackets) open('http.pcap', true);
    try {
      setFilter((localStorage.getItem('wireshark-filter') || '').slice(0, 256));
    } catch {}
    return () => {
      request.current = null;
    };
  }, [initialPackets, open]);
  const fn = useMemo(() => displayPredicate(filter), [filter]);
  const start = Number(packets[0]?.timestamp || 0);
  const rows = useMemo(() => {
    if (!fn) return [];
    const result = packets.filter(fn);
    if (sort.col || sort.order < 0)
      result.sort((a, b) => {
        const key = ['number', 'timestamp', 'src', 'dest', 'label', 'len', 'info'][sort.col];
        return (
          sort.order *
          (typeof a[key] === 'number' || key === 'timestamp'
            ? Number(a[key]) - Number(b[key])
            : a[key].localeCompare(b[key], undefined, { numeric: true }))
        );
      });
    return result;
  }, [packets, sort, fn]);
  const current = rows.find((p) => p.number === selection) || rows[0],
    index = rows.indexOf(current);
  const layers = useMemo(() => layersFor(current), [current]);
  const field =
    typeof fieldKey === 'object' ? fieldKey : layers.flatMap((l) => l.rows).find((f) => f.key === fieldKey);
  const pick = (f) => {
    setField(f.group ? f.key : f);
    if (f.group) expand({ ...expanded, [f.group]: true });
  };
  const choose = useCallback((p) => {
    if (!p) return;
    select(p.number);
    setField('');
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (index < 0 || index === rows.length - 1) {
      replay(false);
      return;
    }
    const timer = setTimeout(() => choose(rows[index + 1]), 450);
    return () => clearTimeout(timer);
  }, [playing, rows, index, choose]);
  const play = () => {
    if (index === rows.length - 1) choose(rows[0]);
    replay(true);
  };
  const focusSearch = () => {
    search.current.focus();
    search.current.select();
  };
  const clear = () => {
    setSearch('');
    show('');
    focusSearch();
  };
  const openFile = () => file.current.click(),
    reset = () => {
      setSearch('');
      choose(packets[0]);
      arrange({ col: 0, order: 1 });
      replay(false);
      setField('');
    };
  const back = () => choose(rows[index - 1]),
    next = () => choose(rows[index + 1]),
    first = () => choose(rows[0]),
    last = () => choose(rows[rows.length - 1]);
  const toggle = () => colorize(!colors),
    bigger = () => zoom(Math.min(19, font + 1)),
    smaller = () => zoom(Math.max(11, font - 1));
  const csv = () => exportRows(rows, start);
  const protocols = [...new Set(packets.map((p) => protocolName(p.protocol)))];
  const status = field
    ? field.name + ' (' + field.key + '), ' + field.size + ' bytes'
    : name + ' · Offline';
  const tools = [
    ['play', 'Play displayed packets', play, !rows.length || playing],
    ['stop', 'Stop replay', () => replay(false), !playing],
    [
      'reload',
      'Restart replay',
      () => {
        first();
        replay(true);
      },
      !rows.length,
    ],
    ['open', 'Open capture', openFile],
    ['save', 'Export displayed CSV', csv, !rows.length],
    ['clear', 'Clear all filters', clear, !filter],
    ['find', 'Find packet', focusSearch],
    ['prev', 'Previous packet', back, index < 1],
    ['next', 'Next packet', next, index < 0 || index === rows.length - 1],
    ['first', 'First packet', first, !rows.length],
    ['last', 'Last packet', last, !rows.length],
    ['chart', 'Traffic insights', () => show('Traffic insights')],
    ['color', 'Toggle packet coloring', toggle, false, colors],
    ['zoom', 'Zoom in', bigger, font >= 19],
    ['shrink', 'Zoom out', smaller, font <= 11],
    [
      'fit',
      'Reset layout',
      () => {
        zoom(14);
        setTop(46);
        setBottom(77);
      },
    ],
  ];
  const menus = {
    File: [
      ['Open capture…', openFile],
      ['HTTP sample', () => open('http.pcap')],
      ['DNS sample', () => open('dns.pcap')],
      ['Save capture…', () => download(buffer, name, 'application/octet-stream'), !buffer],
      ['Export displayed CSV…', csv, !rows.length],
    ],
    Edit: [
      ['Find packet', focusSearch],
      ['Clear all filters', clear, !filter],
      [
        'Mark / unmark packet',
        () =>
          mark(
            marked.includes(current.number)
              ? marked.filter((n) => n !== current.number)
              : [...marked, current.number],
          ),
        !current,
      ],
      ['Show marked packets', () => show('Marked packets'), !marked.length],
    ],
    View: [
      ['Colorize packet list', toggle],
      ['Coloring rules…', () => show('Coloring rules')],
      ['Zoom in', bigger],
      ['Zoom out', smaller],
      ['Reset layout', tools.at(-1)[2]],
      ['Collapse packet details', () => expand({})],
      ['Expand packet details', () => expand(Object.fromEntries(layers.map((l) => [l.id, true])))],
    ],
    Go: [
      ['First packet', first, !rows.length],
      ['Previous packet', back, index < 1],
      ['Next packet', next, index < 0 || index === rows.length - 1],
      ['Last packet', last, !rows.length],
      ['Go to packet…', () => show('Go to packet')],
    ],
    Capture: [
      ['Replay displayed packets', play, !rows.length],
      ['Stop replay', () => replay(false), !playing],
      ['Reset display', reset],
    ],
    Analyze: [
      ['Display filters…', () => show('Display filters')],
      ['Filter by source', () => setSearch('ip.src == ' + current.src), !current?.ip],
      ['Filter by destination', () => setSearch('ip.dst == ' + current.dest), !current?.ip],
    ],
    Statistics: [
      ['Traffic insights', () => show('Traffic insights')],
      ['I/O graph', () => show('I/O graph'), !rows.length],
      ['Flow graph', () => show('Flow graph'), !rows.length],
    ],
    Tools: [
      ['Coloring rules…', () => show('Coloring rules')],
      ['Export displayed CSV…', csv, !rows.length],
    ],
    Help: [
      ['Keyboard shortcuts', () => show('About this viewer')],
      ['Supported formats', () => show('About this viewer')],
    ],
  };
  const keyDown = (e) => {
    if (e.key === 'Escape' && panel) {
      e.preventDefault();
      e.stopPropagation();
      show('');
      return;
    }
    if (!(e.ctrlKey || e.metaKey)) return;
    const action = { '/': focusSearch, f: focusSearch, o: openFile, g: () => show('Go to packet') }[e.key];
    if (action) {
      e.stopPropagation();
      e.preventDefault();
      action();
    }
  };
  return (
    <div
      className={s.root}
      data-viewer="pcap"
      onKeyDown={keyDown}
      style={{ '--font': font + 'px' }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const f = e.dataTransfer.files[0];
        if (f) open(f);
      }}
    >
      <MenuBar menus={menus} filename={name} />
      <input
        hidden
        ref={file}
        aria-label="Open capture file"
        type="file"
        accept=".pcap,.pcapng,.cap"
        onChange={(e) => {
          const f = e.target.files[0];
          if (f) open(f);
          e.target.value = '';
        }}
      />
      <div className={s.tools} role="toolbar" aria-label="Packet tools">
        {tools.map(([icon, title, run, disabled, pressed]) => (
          <button
            key={icon}
            type="button"
            title={title}
            data-icon={icon}
            aria-label={title}
            aria-pressed={pressed}
            disabled={disabled}
            onClick={run}
          >
            <Icon name={icon} />
          </button>
        ))}
      </div>
      <div className={s.bar}>
        <button title="Saved filters" aria-label="Saved filters" onClick={() => show('Display filters')}>
          <Icon name="flag" />
        </button>
        <input
          ref={search}
          type="text"
          aria-invalid={!fn}
          aria-label="Display filter"
          maxLength={256}
          placeholder="Apply a display filter …  <Ctrl-/>"
          value={filter}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') first();
            if (e.key === 'Escape' && filter) {
              e.stopPropagation();
              clear();
            }
          }}
        />
        {filter && (
          <button onClick={clear} aria-label="Remove display filter">
            ×
          </button>
        )}
        <button className={s.apply} aria-label="Apply filter" disabled={!fn} onClick={first}>
          <Icon name="next" />
        </button>
        <button onClick={() => show('Display filters')}>Expression…</button>
        <button
          disabled={!filter || !fn}
          aria-label="Save display filter"
          title="Save in this window"
          onClick={() => {
            save([...new Set([...preset, filter])]);
            show('Display filters');
          }}
        >
          +
        </button>
      </div>
      {error && (
        <div role="alert" className={s.error}>
          {error}
          <button onClick={() => report('')}>Dismiss</button>
        </div>
      )}
      <div
        className={s.panes}
        style={{
          gridTemplateRows:
            'minmax(0,' +
            top +
            'fr) 6px minmax(0,' +
            (bottom - top) +
            'fr) 6px minmax(0,' +
            (100 - bottom) +
            'fr)',
        }}
      >
        {rows.length ? (
          <Table {...{ rows, current, choose, start, sort, arrange, rules, colors, plain, font, marked }} />
        ) : (
          <div className={s.empty}>
            {loading ? (
              'Opening capture…'
            ) : packets.length ? (
              <>
                <strong>{fn ? 'No packets match this filter.' : 'Check your display filter.'}</strong>
                <button onClick={clear}>Clear all filters</button>
              </>
            ) : (
              <>
                <button onClick={() => open('http.pcap')}>Load HTTP sample</button>
                <button onClick={openFile}>Open capture…</button>
              </>
            )}
          </div>
        )}
        <Splitter
          name="Packet list height"
          position={top}
          onChange={(v) => setTop(Math.max(18, Math.min(bottom - 16, v)))}
        />
        <Details {...{ layers, expanded, field, pick }} setExpanded={expand} />
        <Splitter
          name="Packet details height"
          position={bottom}
          onChange={(v) => setBottom(Math.max(top + 16, Math.min(88, v)))}
        />
        <Bytes key={current?.number} {...{ layers, field, pick }} packet={current} />
      </div>
      <footer>
        <span title={status} aria-live="polite">
          {status}
        </span>
        <span>
          Packets: {packets.length} · Displayed: {rows.length} (
          {((100 * rows.length) / (packets.length || 1)).toFixed(1)}%)
        </span>
        <span>Profile: Offline</span>
      </footer>
      {panel && (
        <Popup title={panel} close={() => show('')}>
          {panel === 'Coloring rules' && <ColorRuleEditor rules={rules} onChange={updateRules} />}
          {panel === 'I/O graph' && <TrafficGraph rows={rows} rules={rules} />}
          {panel === 'Traffic insights' && (
            <Statistics
              rows={rows}
              total={packets.length}
              focus={(ip) => {
                setSearch(ip.includes(':') ? ip : 'ip.addr == ' + ip);
                show('');
              }}
            />
          )}
          {panel === 'Flow graph' && (
            <>
              {rows.length > 300 && <p>Showing the first 300 displayed packets.</p>}
              <FlowGraph packets={rows.slice(0, 300)} />
            </>
          )}
          {panel === 'Display filters' && (
            <>
              <p>Search the summary or combine expressions with &amp;&amp; and ||.</p>
              {[...new Set([...preset, ...protocols.map((p) => p.toLowerCase()), ...examples])].map(
                (expr) => (
                  <button
                    key={expr}
                    onClick={() => {
                      setSearch(expr);
                      show('');
                      focusSearch();
                    }}
                  >
                    {expr}
                  </button>
                ),
              )}
              <p>
                <a href="https://www.wireshark.org/docs/dfref/" target="_blank" rel="noreferrer">
                  Display filter docs ↗
                </a>
              </p>
              <button onClick={clear}>Clear all filters</button>
            </>
          )}
          {panel === 'Go to packet' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearch('');
                choose(packets[Number(anchor.current.value) - 1]);
                show('');
              }}
            >
              <label>
                Frame number{' '}
                <input
                  aria-label="Frame number"
                  ref={anchor}
                  type="number"
                  defaultValue={current?.number || 1}
                  min={1}
                  max={packets.length}
                  required
                />
              </label>
              <button disabled={!packets.length}>Go</button>
            </form>
          )}
          {panel === 'Marked packets' &&
            marked.map((n) => (
              <button
                key={n}
                onClick={() => {
                  setSearch('');
                  choose(packets[n - 1]);
                  show('');
                }}
              >
                #{n} {packets[n - 1]?.info}
              </button>
            ))}
          {panel === 'About this viewer' && (
            <>
              <p>
                Offline teaching viewer · Ethernet PCAP and PCAPNG enhanced packet blocks. Up to 16 MiB and
                20,000 packets. Includes basic IPv4, TCP, UDP, HTTP and DNS fields. Other frames may show
                only Ethernet details.
              </p>
              <p>
                Open or drop a local capture. The play button steps through displayed packets. There is no
                live capture or decryption. Display filter text is remembered in this browser. Clear it
                before leaving a shared device.
              </p>
              <p>
                Ctrl+O opens a file. Ctrl+/ focuses the filter. Ctrl+G jumps to a frame. Use the arrow keys
                in the packet list or on a pane divider.
              </p>
              <a href="https://www.wireshark.org/docs/dfref/" rel="noreferrer" target="_blank">
                Display filter docs ↗
              </a>
            </>
          )}
        </Popup>
      )}
      {packets.some((p) => p.plaintext) && (
        <button onClick={() => setPlain(!plain)}>
          {plain ? 'Hide sample annotation' : 'Show sample annotation'}
        </button>
      )}
    </div>
  );
}
