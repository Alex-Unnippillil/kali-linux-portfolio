/** Bounded, local Ethernet reader. Byte ranges always refer to captured bytes. */
export interface ParsedPacket {
  number: number;
  timestamp: string;
  len: number;
  src: string;
  dest: string;
  protocol: number;
  info: string;
  label: string;
  sport?: number;
  dport?: number;
  transport?: number;
  payload?: number;
  ip?: number;
  data: Uint8Array;
}

export const word = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
export const long = (b: Uint8Array, i: number) => word(b, i) * 65536 + word(b, i + 2);
export const mac = (b: Uint8Array, i: number) =>
  Array.from(b.subarray(i, i + 6), (v) => v.toString(16).padStart(2, '0')).join(':');
const ascii = (b: Uint8Array) =>
  Array.from(b, (x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('');
function ethernet(data: Uint8Array, number: number, len: number, timestamp: string) {
  const p: ParsedPacket = {
    data,
    number,
    timestamp,
    len,
    src: '',
    dest: '',
    protocol: 0,
    label: 'Data',
    info: 'Short Ethernet frame',
  };
  if (data.length < 14) return p;
  p.src = mac(data, 6);
  p.dest = mac(data, 0);
  const ip = word(data, 12) === 0x8100 ? 18 : 14;
  const ether = word(data, ip - 2);
  p.label = ether === 0x86dd ? 'IPv6' : ether === 0x0806 ? 'ARP' : 'Ethernet';
  p.info = 'EtherType 0x' + ether.toString(16).padStart(4, '0');
  if (ether !== 0x0800 || data.length < ip + 20 || data[ip] >> 4 !== 4) return p;
  const size = (data[ip] & 15) * 4,
    t = ip + size,
    end = Math.min(data.length, ip + word(data, ip + 2));
  if (size < 20 || t > end) return p;
  p.ip = ip;
  p.src = data.subarray(ip + 12, ip + 16).join('.');
  p.dest = data.subarray(ip + 16, ip + 20).join('.');
  const proto = (p.protocol = data[ip + 9]);
  p.label = proto === 1 ? 'ICMP' : proto === 6 ? 'TCP' : proto === 17 ? 'UDP' : 'IPv4';
  p.info = 'IPv4 protocol ' + proto;
  if (word(data, ip + 6) & 0x1fff) {
    p.info = 'IPv4 fragment';
    return p;
  }
  if ((proto !== 6 && proto !== 17) || end < t + (proto === 6 ? 20 : 8)) return p;
  const start = proto === 6 ? t + (data[t + 12] >> 4) * 4 : t + 8;
  if (start < t + (proto === 6 ? 20 : 8) || start > end) return p;
  p.transport = t;
  p.payload = start;
  p.sport = word(data, t);
  p.dport = word(data, t + 2);
  const body = data.subarray(start, end);
  p.info = p.sport + ' → ' + p.dport;
  if (proto === 6) {
    const flags = ['FIN', 'SYN', 'RST', 'PSH', 'ACK', 'URG', 'ECE', 'CWR'].filter(
      (_, i) => data[t + 13] & (1 << i),
    );
    p.info +=
      ' [' +
      flags.join(', ') +
      '] Seq=' +
      long(data, t + 4) +
      ' Ack=' +
      long(data, t + 8) +
      ' Win=' +
      word(data, t + 14) +
      ' Len=' +
      body.length;
    const line = ascii(body.subarray(0, Math.min(160, body.indexOf(13) < 0 ? 160 : body.indexOf(13))));
    if (/^(?:GET |POST |HEAD |OPTIONS |PUT |DELETE |HTTP\/1\.[01] )/.test(line)) {
      p.label = 'HTTP';
      p.info = line;
    }
  } else if ((p.sport === 53 || p.dport === 53) && body.length >= 12) {
    p.label = 'DNS';
    const labels = [];
    for (
      let i = 12;
      i < body.length && i < 267 && body[i] > 0 && body[i] <= 63 && i + body[i] < body.length;
      i += body[i] + 1
    )
      labels.push(ascii(body.subarray(i + 1, i + 1 + body[i])));
    p.info =
      (body[2] & 128 ? 'Standard query response' : 'Standard query') +
      ' 0x' +
      word(body, 0).toString(16).padStart(4, '0') +
      ' ' +
      labels.join('.');
  } else p.info += ' Len=' + body.length;
  return p;
}

const invalid = (): never => {
  throw new Error('Invalid or incomplete capture. Choose an Ethernet PCAP or PCAPNG file.');
};
const checkLink = (link: number) => {
  if (link !== 1) throw new Error('This viewer supports Ethernet captures only.');
};
export function parsePcap(buf: ArrayBuffer): ParsedPacket[] {
  if (buf.byteLength < 24) invalid();
  if (buf.byteLength > 16 * 1024 * 1024) throw new Error('Choose a capture up to 16 MiB.');
  const v = new DataView(buf),
    magic = v.getUint32(0);
  let little = magic === 0xd4c3b2a1 || magic === 0x4d3cb2a1;
  const u32 = (i: number) => v.getUint32(i, little),
    u16 = (i: number) => v.getUint16(i, little);
  const packets: ParsedPacket[] = [];
  const add = (start: number, end: number, cap: number, len: number, stamp: string) => {
    if (cap > len || start + cap > end) invalid();
    if (packets.length >= 20000) throw new Error('Choose up to 20,000 packets.');
    packets.push(ethernet(new Uint8Array(buf, start, cap), packets.length + 1, len, stamp));
  };
  if (magic === 0x0a0d0d0a) {
    const interfaces: { link: number; scale: bigint }[] = [];
    for (let off = 0; off < v.byteLength; ) {
      if (off + 12 > v.byteLength) invalid();
      if (v.getUint32(off) === 0x0a0d0d0a) {
        little = v.getUint32(off + 8) === 0x4d3c2b1a;
        if (u32(off + 8) !== 0x1a2b3c4d) invalid();
        interfaces.length = 0;
      }
      const type = u32(off),
        size = u32(off + 4),
        end = off + size - 4;
      if (size < 12 || size % 4 || end + 4 > v.byteLength || u32(end) !== size) invalid();
      if (type === 0x0a0d0d0a && size < 28) invalid();
      if (type === 1) {
        if (size < 20 || interfaces.length >= 1024) invalid();
        let scale = 1000000n;
        for (let i = off + 16; i + 4 <= end; ) {
          const code = u16(i),
            n = u16(i + 2);
          if (!code) break;
          if (i + 4 + n > end) invalid();
          if (code === 9 && n === 1) {
            const r = v.getUint8(i + 4);
            scale = (r & 128 ? 2n : 10n) ** BigInt(r & 127);
          }
          i += 4 + Math.ceil(n / 4) * 4;
        }
        interfaces.push({ link: u16(off + 8), scale });
      }
      if (type === 6) {
        if (size < 32) invalid();
        const iface = interfaces[u32(off + 8)];
        if (!iface) invalid();
        checkLink(iface.link);
        const ns = (((BigInt(u32(off + 12)) << 32n) + BigInt(u32(off + 16))) * 1000000000n) / iface.scale;
        add(
          off + 28,
          end,
          u32(off + 20),
          u32(off + 24),
          String(ns / 1000000000n) + '.' + String(ns % 1000000000n).padStart(9, '0'),
        );
      }
      if (type === 2 || type === 3) throw new Error('Use PCAPNG enhanced packet blocks or classic PCAP.');
      off += size;
    }
  } else {
    if (![0xd4c3b2a1, 0xa1b2c3d4, 0x4d3cb2a1, 0xa1b23c4d].includes(magic) || u16(4) !== 2) invalid();
    checkLink(u32(20) & 65535);
    const digits = u32(0) === 0xa1b23c4d ? 9 : 6;
    for (let off = 24; off < v.byteLength; ) {
      if (off + 16 > v.byteLength || u32(off + 4) >= 10 ** digits) invalid();
      const cap = u32(off + 8);
      add(
        off + 16,
        v.byteLength,
        cap,
        u32(off + 12),
        u32(off) + '.' + String(u32(off + 4)).padStart(digits, '0'),
      );
      off += 16 + cap;
    }
  }
  if (!packets.length) throw new Error('No packet records in this file.');
  return packets;
}
export default parsePcap;
