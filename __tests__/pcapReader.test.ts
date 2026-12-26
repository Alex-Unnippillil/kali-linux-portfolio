import { readFileSync } from 'node:fs';
import { parsePcap } from '../utils/pcap';
import { displayPredicate } from '../components/apps/wireshark/utils';

function fixture(name: string) {
  return Uint8Array.from(readFileSync('public/samples/wireshark/' + name + '.pcap')).buffer;
}
it('opens valid sample records and connects transport fields with real byte offsets', () => {
  const packets = parsePcap(fixture('http'));
  expect(packets).toHaveLength(48);
  expect(packets[5]).toMatchObject({
    ip: 14,
    transport: 34,
    payload: 54,
    sport: 50200,
    dport: 80,
    label: 'HTTP',
    info: 'GET / HTTP/1.1',
  });
  expect(packets.filter(displayPredicate('tcp.port == 80 && frame.len > 80')!)).toHaveLength(8);
  expect(displayPredicate('ip.src == 999.0.2.1')).toBeNull();
  expect(packets.filter(displayPredicate('dns || frame.number == 4')!)).toHaveLength(9);
  expect(parsePcap(fixture('dns'))).toHaveLength(32);
});
it('rejects truncated records, invalid block lengths and unsupported link types', () => {
  const classic = fixture('http');
  expect(() => parsePcap(classic.slice(0, -1))).toThrow();
  new DataView(classic).setUint32(20, 101, true);
  expect(() => parsePcap(classic)).toThrow(/Ethernet/);
  const block = new ArrayBuffer(40),
    v = new DataView(block);
  [0x0a0d0d0a, 28, 0x1a2b3c4d, 1, 0xffffffff, 0xffffffff, 28, 6, 0, 0].forEach((n, i) =>
    v.setUint32(i * 4, n, true),
  );
  expect(() => parsePcap(block)).toThrow(/Invalid/);
});
it('respects enhanced packet block boundaries and interface timestamp resolution', () => {
  const bytes = parsePcap(fixture('http'))[5].data;
  const size = 32 + 4 * Math.ceil(bytes.length / 4);
  const result = new ArrayBuffer(60 + size),
    v = new DataView(result);
  [
    0x0a0d0d0a,
    28,
    0x1a2b3c4d,
    1,
    0xffffffff,
    0xffffffff,
    28,
    1,
    32,
    1,
    65535,
    0x00010009,
    9,
    0,
    32,
    6,
    size,
    0,
    0,
    1250000000,
    bytes.length,
    bytes.length,
  ].forEach((n, i) => v.setUint32(i * 4, n, true));
  new Uint8Array(result, 88, bytes.length).set(bytes);
  v.setUint32(60 + size - 4, size, true);
  expect(parsePcap(result)[0]).toMatchObject({ timestamp: '1.250000000', info: 'GET / HTTP/1.1' });
  v.setUint32(60 + 20, 4096, true);
  expect(() => parsePcap(result)).toThrow();
});
