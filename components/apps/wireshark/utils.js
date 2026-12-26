import { colorDefinitions } from './colorDefs';

export const protocolName = (proto) =>
  ({ 6: 'TCP', 17: 'UDP', 1: 'ICMP' })[proto] || String(proto || 'Data');
const fields = {
  'ip.addr': (p) => [p.src, p.dest],
  'ip.src': (p) => [p.src],
  'ip.dst': (p) => [p.dest],
  'frame.len': (p) => [p.len],
  'frame.number': (p) => [p.number],
};
for (const name of ['tcp', 'udp']) {
  for (const [key, ports] of Object.entries({
    port: ['sport', 'dport'],
    srcport: ['sport'],
    dstport: ['dport'],
  })) {
    fields[name + '.' + key] = (p) =>
      p.protocol === (name === 'tcp' ? 6 : 17) ? ports.map((k) => p[k]) : [];
  }
}

function term(input) {
  const s = input.trim();
  if (!s) return null;
  if (s === 'tcp' || s === 'udp' || s === 'icmp')
    return (p) => protocolName(p.protocol).toLowerCase() === s;
  if (s === 'http' || s === 'dns') return (p) => p.label?.toLowerCase() === s;
  if (s === 'ip') return (p) => p.ip != null;
  const m = s.match(/^([a-z.]+)\s*(==|!=|>=|<=|>|<)\s*([\d.]+)$/);
  if (m && Object.hasOwn(fields, m[1])) {
    const [, key, op, token] = m;
    const address = key.startsWith('ip.');
    if (
      address
        ? !['==', '!='].includes(op) ||
          !/^(\d{1,3}\.){3}\d{1,3}$/.test(token) ||
          token.split('.').some((o) => +o > 255)
        : !/^\d+$/.test(token)
    )
      return null;
    const rhs = address ? token : Number(token);
    return (p) => {
      const vals = fields[key](p).filter((v) => v != null);
      if (op === '!=') return vals.length > 0 && !vals.includes(rhs);
      return vals.some((v) =>
        op === '=='
          ? v === rhs
          : op === '>'
            ? v > rhs
            : op === '<'
              ? v < rhs
              : op === '>='
                ? v >= rhs
                : v <= rhs,
      );
    };
  }
  if (/[=<>!&|()]/.test(s)) return null;
  return (p) =>
    [p.src, p.dest, p.label, protocolName(p.protocol), p.info].some((v) => v?.toLowerCase().includes(s));
}

// Parse once per input change. Text without operators is a quick search.
export function displayPredicate(input) {
  if (!input?.trim()) return () => true;
  if (input.length > 256) return null;
  const groups = input
    .toLowerCase()
    .split('||')
    .map((group) => group.split('&&').map(term));
  if (groups.some((g) => g.includes(null))) return null;
  return (p) => groups.some((g) => g.every((fn) => fn(p)));
}
export function matchesDisplayFilter(packet, filter) {
  const predicate = typeof filter === 'function' ? filter : displayPredicate(filter);
  return Boolean(predicate?.(packet));
}
const rulesCache = new WeakMap();
export function getRowColor(packet, rules) {
  const rule = rules.find((r) => {
    if (!r.expression) return false;
    if (rulesCache.get(r)?.text !== r.expression)
      rulesCache.set(r, { text: r.expression, fn: displayPredicate(r.expression) });
    return rulesCache.get(r).fn?.(packet);
  });
  return colorDefinitions.find((c) => c.name === rule?.color)?.className || '';
}
