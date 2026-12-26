import React, { useEffect, useRef } from 'react';
import { word, long, mac } from '../../../utils/pcap';
import s from './Viewer.module.css';

const hex = (n, width = 2) => n.toString(16).padStart(width, '0');
const printable = (v) => (v >= 32 && v <= 126 ? String.fromCharCode(v) : '.');

export function layersFor(p) {
  if (!p) return [];
  const { data: b, ip, transport: t, payload } = p;
  const layers = [];
  const add = (id, label, start, size, rows) =>
    layers.push({
      id,
      label,
      start,
      size,
      rows: rows.map(([name, value, key, offset, n]) => ({
        name,
        value,
        key,
        start: start + offset,
        size: n,
        group: id,
      })),
    });
  add(
    'frame',
    'Frame ' + p.number + ': ' + p.len + ' bytes on wire, ' + b.length + ' bytes captured',
    0,
    b.length,
    [
      ['Arrival time', p.timestamp + ' s since epoch', 'frame.time', 0, 0],
      ['Frame length', p.len, 'frame.len', 0, b.length],
      ['Capture length', b.length, 'frame.cap_len', 0, b.length],
    ],
  );
  if (b.length < 14) return layers;
  add('eth', 'Ethernet II, Src: ' + mac(b, 6) + ', Dst: ' + mac(b, 0), 0, 14, [
    ['Destination', mac(b, 0), 'eth.dst', 0, 6],
    ['Source', mac(b, 6), 'eth.src', 6, 6],
    ['Type', '0x' + hex(word(b, 12), 4), 'eth.type', 12, 2],
  ]);
  if (ip == null) return layers;
  add('ip', 'Internet Protocol Version 4, Src: ' + p.src + ', Dst: ' + p.dest, ip, (b[ip] & 15) * 4, [
    ['Version', 4, 'ip.version', 0, 1],
    ['Header length', (b[ip] & 15) * 4, 'ip.hdr_len', 0, 1],
    ['Total length', word(b, ip + 2), 'ip.len', 2, 2],
    ['Identification', word(b, ip + 4), 'ip.id', 4, 2],
    ['Time to live', b[ip + 8], 'ip.ttl', 8, 1],
    ['Protocol', p.protocol, 'ip.proto', 9, 1],
    ['Source address', p.src, 'ip.src', 12, 4],
    ['Destination address', p.dest, 'ip.dst', 16, 4],
  ]);
  if (t == null) return layers;
  const tcp = p.protocol === 6,
    proto = tcp ? 'tcp' : 'udp';
  add(
    proto,
    (tcp ? 'Transmission Control Protocol' : 'User Datagram Protocol') +
      ', Src Port: ' +
      p.sport +
      ', Dst Port: ' +
      p.dport,
    t,
    payload - t,
    [
      ['Source Port', p.sport, proto + '.srcport', 0, 2],
      ['Destination Port', p.dport, proto + '.dstport', 2, 2],
      ...(tcp
        ? [
            ['Sequence number', long(b, t + 4), 'tcp.seq_raw', 4, 4],
            ['Acknowledgment number', long(b, t + 8), 'tcp.ack_raw', 8, 4],
            ['Header length', payload - t, 'tcp.hdr_len', 12, 1],
            ['Flags', '0x' + hex(b[t + 13]), 'tcp.flags', 13, 1],
            ['Window', word(b, t + 14), 'tcp.window_size_value', 14, 2],
            ['Checksum', '0x' + hex(word(b, t + 16), 4), 'tcp.checksum', 16, 2],
          ]
        : [
            ['Length', word(b, t + 4), 'udp.length', 4, 2],
            ['Checksum', '0x' + hex(word(b, t + 6), 4), 'udp.checksum', 6, 2],
          ]),
    ],
  );
  const n = Math.min(b.length, ip + word(b, ip + 2)) - payload;
  if (n > 0) {
    if (p.label === 'DNS')
      add('dns', 'Domain Name System', payload, n, [
        ['Transaction ID', '0x' + hex(word(b, payload), 4), 'dns.id', 0, 2],
        ['Flags', '0x' + hex(word(b, payload + 2), 4), 'dns.flags', 2, 2],
        ['Questions', word(b, payload + 4), 'dns.count.queries', 4, 2],
        ['Answers', word(b, payload + 6), 'dns.count.answers', 6, 2],
        ['Record data', n - 12 + ' bytes', 'dns.data', 12, n - 12],
      ]);
    else if (p.label === 'HTTP')
      add('http', 'Hypertext Transfer Protocol', payload, n, [
        ['Start line', p.info, 'http', 0, p.info.length],
        ['Message bytes', n, 'data.len', 0, n],
      ]);
    else add('data', 'Data (' + n + ' bytes)', payload, n, [['Length', n, 'data.len', 0, n]]);
  }
  return layers;
}

export function Details({ layers, expanded, setExpanded, field, pick }) {
  const tree = useRef(null);
  useEffect(() => {
    tree.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [field]);
  return (
    <div ref={tree} className={s.details} aria-label="Packet details" role="region" tabIndex={0}>
      {layers.map((layer) => (
        <div key={layer.id}>
          <button
            type="button"
            aria-expanded={!!expanded[layer.id]}
            onClick={() => setExpanded({ ...expanded, [layer.id]: !expanded[layer.id] })}
          >
            <i />
            {layer.label}
          </button>
          {expanded[layer.id] &&
            layer.rows.map((row) => (
              <button
                type="button"
                key={row.key}
                title={row.key}
                aria-pressed={field?.key === row.key}
                onClick={() => pick(row)}
              >
                {row.name}: {row.value}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}

export function Bytes({ packet, layers, field, pick }) {
  const pane = useRef(null),
    b = packet?.data;
  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    if (!field) el.scrollTop = 0;
    else el.querySelector('mark')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [packet, field]);
  const inspect = (e) => {
    const index = e.target.dataset.byte;
    if (index == null) return;
    const row = layers
      .slice(1)
      .flatMap((l) => l.rows)
      .find((f) => f.start <= index && +index < f.start + f.size);
    pick(row || { key: 'data.byte', name: 'Byte ' + index, start: +index, size: 1 });
  };
  const selected = (i) => field && i >= field.start && i < field.start + field.size;
  // Render a page of a large payload at a time. Header selections always return to page one.
  const [page, setPage] = React.useState(0);
  useEffect(() => {
    setPage((active) => {
      if (!field) return 0;
      if (field.start < (active + 1) * 2048 && field.start + field.size > active * 2048) return active;
      return Math.floor(field.start / 2048);
    });
  }, [field, packet]);
  const start = page * 2048;
  return (
    <div role="region" aria-label="Packet bytes" tabIndex={0} className={s.bytes} ref={pane}>
      {b?.length > 2048 && (
        <div>
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous bytes
          </button>{' '}
          {page + 1} / {Math.ceil(b.length / 2048)}{' '}
          <button disabled={start + 2048 >= b.length} onClick={() => setPage(page + 1)}>
            Next bytes
          </button>
        </div>
      )}
      {b?.length ? (
        Array.from({ length: Math.ceil(Math.min(b.length - start, 2048) / 16) }, (_, k) => {
          const offset = start + k * 16,
            bytes = Array.from(b.subarray(offset, offset + 16));
          const chars = (ascii) =>
            bytes.map((v, i) => {
              const Tag = selected(offset + i) ? 'mark' : 'span';
              return (
                <Tag data-byte={offset + i} key={i}>
                  {ascii ? printable(v) : hex(v)}
                </Tag>
              );
            });
          return (
            <div className={s.line} key={offset} onClick={inspect}>
              <b>{hex(offset, 4)}</b>
              <code>{chars(false)}</code>
              <code>{chars(true)}</code>
            </div>
          );
        })
      ) : (
        <p>{packet ? 'No bytes recorded.' : 'Select a packet to inspect its bytes.'}</p>
      )}
    </div>
  );
}
